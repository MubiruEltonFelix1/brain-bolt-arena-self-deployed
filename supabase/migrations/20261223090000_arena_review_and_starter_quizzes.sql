-- Arena: hosts apply, admins approve; plus a starter catalogue.
--
-- 1. New publication status 'pending_review'. A host who asks to publish a
--    quiz that passes validation now gets 'pending_review'; only an admin
--    (admin_arena_quiz_publish / set_arena_publication_status as admin) can
--    make it 'published'. Hosts can still withdraw (draft) or hide.
-- 2. Twelve platform-owned (owner_principal_id NULL), published Arena quizzes
--    across Entertainment, Sports, Politics, Trivia and Mixed, 10 questions
--    each. Idempotent: a quiz id that already exists is skipped.

-- ---------------------------------------------------------------------------
-- 1a. Allow the new status.
-- ---------------------------------------------------------------------------
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
     WHERE conrelid = 'public.quizzes'::regclass AND contype = 'c'
       AND pg_get_constraintdef(oid) LIKE '%arena_publication_status%'
  LOOP
    EXECUTE format('ALTER TABLE public.quizzes DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.quizzes
  ADD CONSTRAINT quizzes_arena_publication_status_check
  CHECK (arena_publication_status IN ('draft', 'pending_review', 'published', 'hidden', 'archived'));

-- ---------------------------------------------------------------------------
-- 1b. Hosts apply; admins publish. Same signature and return as before.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_arena_publication_status(p_quiz_id uuid, p_status text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_owner uuid;
  v_is_admin boolean;
  v_state jsonb;
  v_status text := p_status;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'auth required'; END IF;
  IF p_status NOT IN ('draft', 'pending_review', 'published', 'hidden', 'archived') THEN
    RAISE EXCEPTION 'invalid status %', p_status;
  END IF;
  IF p_status = 'archived' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  SELECT q.owner_principal_id INTO v_owner FROM public.quizzes q WHERE q.id = p_quiz_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'quiz_not_found'; END IF;

  v_is_admin := public.is_admin();
  IF NOT v_is_admin AND v_owner IS DISTINCT FROM public.principal_for_user(auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  -- A host's "publish" is an application: validate, then queue for review.
  IF NOT v_is_admin AND p_status IN ('published', 'pending_review') THEN
    v_state := public.validate_arena_quiz(p_quiz_id);
    IF NOT COALESCE((v_state ->> 'is_eligible')::boolean, false) THEN
      RAISE EXCEPTION 'not_eligible: %', v_state;
    END IF;
    v_status := 'pending_review';
  END IF;

  UPDATE public.quizzes
     SET arena_publication_status = v_status,
         arena_published_at = CASE WHEN v_status = 'published' THEN now() ELSE arena_published_at END
   WHERE id = p_quiz_id;

  IF v_is_admin THEN
    INSERT INTO public.arena_moderation_log(quiz_id, actor_id, action, payload)
      VALUES (p_quiz_id, auth.uid(), 'set_publication_status',
              jsonb_build_object('status', v_status, 'admin_override', true));
  END IF;

  RETURN public.get_arena_publication_state(p_quiz_id);
END; $$;

GRANT EXECUTE ON FUNCTION public.set_arena_publication_status(uuid, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. Starter catalogue.
-- Each quiz: id, title, description, category, difficulty, tags, and
-- questions as [text, [options], correct_index].
-- ---------------------------------------------------------------------------
DO $seed$
DECLARE
  q jsonb;
  item jsonb;
  v_id uuid;
  v_pos int;
BEGIN
  FOR q IN SELECT value FROM jsonb_array_elements($json$[
  {"id":"b0a7e5ea-0000-4000-8000-000000000001","title":"Movie Magic","category":"Entertainment","difficulty":"easy","tags":"movies;film;cinema","description":"Blockbusters, classics and the lines everyone quotes.","q":[
    ["Which film won the very first Academy Award for Best Picture?",["Wings","Sunrise","The Jazz Singer","Metropolis"],0],
    ["Who directed Jurassic Park (1993)?",["James Cameron","Steven Spielberg","George Lucas","Ridley Scott"],1],
    ["In The Lion King, what is Simba's father called?",["Scar","Rafiki","Mufasa","Zazu"],2],
    ["Which saga features the line \"May the Force be with you\"?",["Star Trek","Dune","The Matrix","Star Wars"],3],
    ["Who played Jack Dawson in Titanic?",["Leonardo DiCaprio","Brad Pitt","Matt Damon","Johnny Depp"],0],
    ["Which studio made Toy Story?",["DreamWorks","Pixar","Illumination","Studio Ghibli"],1],
    ["In which fictional country is Black Panther set?",["Genovia","Zamunda","Wakanda","Latveria"],2],
    ["What is the wizarding school in Harry Potter called?",["Beauxbatons","Durmstrang","Ilvermorny","Hogwarts"],3],
    ["Which trilogy is set in Middle-earth?",["The Lord of the Rings","The Chronicles of Narnia","The Hunger Games","Divergent"],0],
    ["Who played the Joker in The Dark Knight (2008)?",["Jack Nicholson","Heath Ledger","Jared Leto","Joaquin Phoenix"],1]]},
  {"id":"b0a7e5ea-0000-4000-8000-000000000002","title":"Music Legends","category":"Entertainment","difficulty":"easy","tags":"music;artists;bands","description":"From Afrobeat to pop royalty: how well do you know the greats?","q":[
    ["Which band released the album Abbey Road?",["The Rolling Stones","The Beatles","Queen","Pink Floyd"],1],
    ["Who is known as the \"King of Pop\"?",["Elvis Presley","Prince","Michael Jackson","Stevie Wonder"],2],
    ["Bob Marley is most associated with which genre?",["Reggae","Jazz","Blues","Soul"],0],
    ["How many keys does a standard piano have?",["76","61","92","88"],3],
    ["Freddie Mercury was the lead singer of which band?",["Queen","Genesis","U2","The Who"],0],
    ["Which artist released the album Lemonade in 2016?",["Rihanna","Adele","Beyoncé","Taylor Swift"],2],
    ["Fela Kuti pioneered which genre?",["Highlife","Afrobeat","Bongo Flava","Kwaito"],1],
    ["How many strings does a standard guitar have?",["Four","Five","Seven","Six"],3],
    ["Which rapper's real name is Marshall Mathers?",["Eminem","Jay-Z","Drake","Nas"],0],
    ["Which country does ABBA come from?",["Norway","Denmark","Sweden","Finland"],2]]},
  {"id":"b0a7e5ea-0000-4000-8000-000000000003","title":"TV & Streaming","category":"Entertainment","difficulty":"medium","tags":"tv;series;streaming","description":"Binge-watcher? Prove it with the shows everyone talks about.","q":[
    ["In Friends, what is the coffee shop called?",["Central Perk","The Daily Grind","Java Joe's","Monk's Café"],0],
    ["Which series is built around the Iron Throne?",["The Witcher","Vikings","Game of Thrones","The Last Kingdom"],2],
    ["In Breaking Bad, which subject does Walter White teach?",["Physics","Chemistry","Biology","Maths"],1],
    ["Which service produced Stranger Things?",["HBO","Disney+","Prime Video","Netflix"],3],
    ["In which town do The Simpsons live?",["Springfield","Shelbyville","Quahog","South Park"],0],
    ["Squid Game comes from which country?",["Japan","China","South Korea","Thailand"],2],
    ["In The Office (US), which company do the characters work for?",["Dunder Mifflin","Initech","Wernham Hogg","Vance Refrigeration"],0],
    ["Which show follows the Shelby crime family in Birmingham?",["Boardwalk Empire","Peaky Blinders","Gangs of London","The Sopranos"],1],
    ["Who plays Sherlock Holmes in the BBC series Sherlock?",["Martin Freeman","Tom Hiddleston","Matt Smith","Benedict Cumberbatch"],3],
    ["The Crown is a drama about which royal family?",["The British","The Spanish","The Dutch","The Swedish"],0]]},
  {"id":"b0a7e5ea-0000-4000-8000-000000000004","title":"Football Fever","category":"Sports","difficulty":"easy","tags":"football;soccer;world-cup","description":"World Cups, legends and the beautiful game.","q":[
    ["How many players does each team have on the pitch?",["Ten","Eleven","Twelve","Nine"],1],
    ["Which country won the first World Cup in 1930?",["Brazil","Italy","Argentina","Uruguay"],3],
    ["Which country has won the most men's World Cups?",["Brazil","Germany","Italy","Argentina"],0],
    ["Which club plays its home games at Old Trafford?",["Liverpool","Manchester City","Manchester United","Everton"],2],
    ["Lionel Messi won the 2022 World Cup with which country?",["Spain","Argentina","Portugal","France"],1],
    ["How long is a regulation professional match?",["80 minutes","100 minutes","90 minutes","120 minutes"],2],
    ["Which player is nicknamed \"CR7\"?",["Cristiano Ronaldo","Ronaldinho","Carlos Roberto","Cesc Fàbregas"],0],
    ["Which African country reached the 2022 World Cup semi-finals?",["Senegal","Ghana","Cameroon","Morocco"],3],
    ["Which card means a player is sent off?",["Yellow card","Red card","Green card","Blue card"],1],
    ["Which club has won the most European Cups / Champions Leagues?",["AC Milan","Bayern Munich","Real Madrid","Liverpool"],2]]},
  {"id":"b0a7e5ea-0000-4000-8000-000000000005","title":"Olympic Glory","category":"Sports","difficulty":"medium","tags":"olympics;athletics;medals","description":"Rings, records and the greatest Olympians.","q":[
    ["How many rings are on the Olympic flag?",["Four","Six","Five","Seven"],2],
    ["Where were the first modern Olympics held in 1896?",["Athens","Paris","London","Rome"],0],
    ["Usain Bolt represents which country?",["Trinidad and Tobago","Jamaica","Bahamas","Barbados"],1],
    ["Which swimmer has won the most Olympic gold medals?",["Mark Spitz","Ian Thorpe","Ryan Lochte","Michael Phelps"],3],
    ["How often are the Summer Olympics held?",["Every two years","Every three years","Every four years","Every five years"],2],
    ["Which city hosted the 2012 Summer Olympics?",["London","Beijing","Rio de Janeiro","Sydney"],0],
    ["Kenyan athletes are famous for dominating which events?",["Sprints","Long-distance running","Swimming","Gymnastics"],1],
    ["Which city hosted the Summer Olympics held in 2021?",["Paris","Beijing","Seoul","Tokyo"],3],
    ["In which sport is a \"triple axel\" performed?",["Diving","Gymnastics","Figure skating","Ski jumping"],2],
    ["Which city hosts the 2028 Summer Olympics?",["Los Angeles","Brisbane","Madrid","Toronto"],0]]},
  {"id":"b0a7e5ea-0000-4000-8000-000000000006","title":"World Sports Mix","category":"Sports","difficulty":"medium","tags":"sports;tennis;cricket;rugby","description":"Courts, pitches, tracks and tables from around the world.","q":[
    ["How many players per team are on a basketball court?",["Six","Five","Seven","Four"],1],
    ["Wimbledon is played on which surface?",["Clay","Hard court","Carpet","Grass"],3],
    ["How many balls are in a standard cricket over?",["Six","Five","Eight","Four"],0],
    ["Which sport uses a shuttlecock?",["Squash","Table tennis","Badminton","Lacrosse"],2],
    ["In golf, what is one stroke under par called?",["Eagle","Birdie","Bogey","Albatross"],1],
    ["The Stanley Cup is awarded in which sport?",["Ice hockey","Baseball","Lacrosse","Curling"],0],
    ["How many points is a touchdown worth in American football?",["Three","Seven","Two","Six"],3],
    ["What is the standard maximum break in snooker?",["100","147","155","180"],1],
    ["Which country won the 2023 Rugby World Cup?",["New Zealand","France","South Africa","England"],2],
    ["Which country hosts the Tour de France?",["France","Italy","Spain","Belgium"],0]]},
  {"id":"b0a7e5ea-0000-4000-8000-000000000007","title":"World Politics 101","category":"Politics","difficulty":"medium","tags":"politics;government;un","description":"Institutions, alliances and how the world is governed.","q":[
    ["How many member states does the United Nations have?",["188","193","201","176"],1],
    ["In which city is the UN headquarters?",["Geneva","Vienna","Paris","New York City"],3],
    ["How many permanent members sit on the UN Security Council?",["Five","Seven","Ten","Fifteen"],0],
    ["How many years is a US presidential term?",["Five","Six","Four","Three"],2],
    ["Which city hosts most European Union institutions?",["Strasbourg","Brussels","Luxembourg","Frankfurt"],1],
    ["What does NATO stand for?",["North Atlantic Treaty Organization","National Allied Trade Office","Northern Alliance Treaty Order","North American Trade Organization"],0],
    ["In which year did Nelson Mandela become President of South Africa?",["1990","1999","1984","1994"],3],
    ["What is the US national legislature called?",["Parliament","Congress","The Diet","The Assembly"],1],
    ["How many chambers does a bicameral legislature have?",["One","Three","Two","Four"],2],
    ["Which UN body settles legal disputes between states?",["International Court of Justice","General Assembly","Security Council","World Bank"],0]]},
  {"id":"b0a7e5ea-0000-4000-8000-000000000008","title":"Africa & the World","category":"Politics","difficulty":"medium","tags":"africa;independence;history;politics","description":"Independence, leaders and the institutions shaping the continent.","q":[
    ["Where is the African Union headquartered?",["Nairobi","Addis Ababa","Abuja","Johannesburg"],1],
    ["In 1957, which country became the first in sub-Saharan Africa to gain independence from colonial rule?",["Nigeria","Kenya","Senegal","Ghana"],3],
    ["In which year did Uganda gain independence?",["1962","1960","1963","1957"],0],
    ["What is the capital of Uganda?",["Entebbe","Jinja","Kampala","Gulu"],2],
    ["Where is the East African Community headquartered?",["Arusha","Kigali","Dar es Salaam","Kampala"],0],
    ["Who was Ghana's first president?",["Jerry Rawlings","John Kufuor","Kwame Nkrumah","Kofi Annan"],2],
    ["Julius Nyerere was the first president of which country?",["Kenya","Tanzania","Zambia","Malawi"],1],
    ["What is the capital of Kenya?",["Mombasa","Kisumu","Nakuru","Nairobi"],3],
    ["Kofi Annan led which organisation from 1997 to 2006?",["The United Nations","The African Union","The World Bank","The Commonwealth"],0],
    ["What colour is the background of the UN flag?",["White","Dark blue","Light blue","Green"],2]]},
  {"id":"b0a7e5ea-0000-4000-8000-000000000009","title":"General Trivia","category":"Trivia","difficulty":"easy","tags":"trivia;general-knowledge;geography","description":"The classic pub-quiz warm-up. How many can you get?","q":[
    ["How many continents are there?",["Five","Six","Seven","Eight"],2],
    ["Which is the largest ocean?",["Pacific","Atlantic","Indian","Arctic"],0],
    ["How many days are in a leap year?",["364","365","367","366"],3],
    ["What is the tallest mountain above sea level?",["K2","Mount Everest","Kilimanjaro","Mont Blanc"],1],
    ["What is the longest river in Africa?",["The Nile","The Congo","The Niger","The Zambezi"],0],
    ["Which planet is known as the Red Planet?",["Venus","Jupiter","Mars","Mercury"],2],
    ["How many sides does a hexagon have?",["Five","Six","Seven","Eight"],1],
    ["What is the capital of Japan?",["Osaka","Kyoto","Seoul","Tokyo"],3],
    ["Which language has the most native speakers?",["Mandarin Chinese","English","Spanish","Hindi"],0],
    ["What is the largest hot desert in the world?",["Kalahari","Gobi","Sahara","Arabian"],2]]},
  {"id":"b0a7e5ea-0000-4000-8000-000000000010","title":"Science & Nature","category":"Trivia","difficulty":"medium","tags":"science;nature;space","description":"Atoms, animals and the universe in ten questions.","q":[
    ["Which gas do plants absorb from the air?",["Oxygen","Nitrogen","Carbon dioxide","Helium"],2],
    ["What is H2O?",["Water","Hydrogen peroxide","Salt","Ozone"],0],
    ["What is the hardest natural substance?",["Quartz","Diamond","Granite","Steel"],1],
    ["How many bones are in the adult human body?",["186","212","198","206"],3],
    ["What is the closest star to Earth?",["The Sun","Proxima Centauri","Sirius","Polaris"],0],
    ["What is the largest mammal?",["African elephant","Giraffe","Blue whale","Sperm whale"],2],
    ["In animal and plant cells, where is most DNA kept?",["Cell membrane","Nucleus","Ribosome","Cytoplasm"],1],
    ["At sea level, at what temperature does water boil?",["90°C","110°C","120°C","100°C"],3],
    ["Which is the largest planet in our solar system?",["Jupiter","Saturn","Neptune","Earth"],0],
    ["Which force keeps us on the ground?",["Magnetism","Friction","Gravity","Inertia"],2]]},
  {"id":"b0a7e5ea-0000-4000-8000-000000000011","title":"Ultimate Mixed Bag","category":"Mixed","difficulty":"medium","tags":"mixed;art;language;history","description":"Art, money, science and stories: a bit of everything.","q":[
    ["Who painted the Mona Lisa?",["Michelangelo","Leonardo da Vinci","Raphael","Vincent van Gogh"],1],
    ["What is the currency of Japan?",["Yuan","Won","Yen","Ringgit"],2],
    ["How many minutes are in a day?",["1,440","1,200","1,600","1,080"],0],
    ["Which country is home to the kangaroo?",["New Zealand","South Africa","Brazil","Australia"],3],
    ["Who wrote Romeo and Juliet?",["Charles Dickens","William Shakespeare","Jane Austen","Mark Twain"],1],
    ["Which company makes the iPhone?",["Apple","Samsung","Google","Nokia"],0],
    ["What is the chemical symbol for gold?",["Ag","Go","Gd","Au"],3],
    ["Which sport is played at Wimbledon?",["Golf","Tennis","Cricket","Rugby"],1],
    ["What is the capital of Canada?",["Ottawa","Toronto","Vancouver","Montreal"],0],
    ["What is the smallest prime number?",["0","1","2","3"],2]]},
  {"id":"b0a7e5ea-0000-4000-8000-000000000012","title":"Quickfire Mixed","category":"Mixed","difficulty":"easy","tags":"mixed;quickfire;fun","description":"Fast, fun and fair. Ten quick ones to test your reflexes.","q":[
    ["How many hours are in a week?",["148","168","158","178"],1],
    ["What colour do you get by mixing blue and yellow?",["Purple","Orange","Green","Brown"],2],
    ["What is the fastest land animal?",["Cheetah","Lion","Pronghorn","Greyhound"],0],
    ["Which is the largest country by area?",["Canada","China","USA","Russia"],3],
    ["How many legs does a spider have?",["Six","Eight","Ten","Twelve"],1],
    ["On which continent is Egypt?",["Africa","Asia","Europe","South America"],0],
    ["At what temperature does water freeze?",["-10°C","10°C","0°C","32°C"],2],
    ["Which planet is closest to the Sun?",["Venus","Mars","Earth","Mercury"],3],
    ["Who was the first person to walk on the Moon?",["Neil Armstrong","Buzz Aldrin","Yuri Gagarin","Michael Collins"],0],
    ["How many players per team are on a volleyball court?",["Five","Seven","Six","Eight"],2]]}
  ]$json$::jsonb)
  LOOP
    v_id := (q ->> 'id')::uuid;
    CONTINUE WHEN EXISTS (SELECT 1 FROM public.quizzes WHERE id = v_id);

    INSERT INTO public.quizzes (
      id, title, description, difficulty, time_per_question, estimated_duration_minutes,
      arena_publication_status, arena_admin_status, arena_published_at, arena_category, tags,
      owner_principal_id, created_at
    ) VALUES (
      v_id, q ->> 'title', q ->> 'description', q ->> 'difficulty', 20, 4,
      'published', 'visible', now(), q ->> 'category', q ->> 'tags',
      NULL, now()
    );

    v_pos := 0;
    FOR item IN SELECT value FROM jsonb_array_elements(q -> 'q') LOOP
      INSERT INTO public.questions (
        quiz_id, position, text, options, correct_index,
        question_type, time_limit_sec, point_value, is_playable, double_points
      ) VALUES (
        v_id, v_pos, item ->> 0, item -> 1, (item ->> 2)::int,
        'mcq', 20, 1000, true, false
      );
      v_pos := v_pos + 1;
    END LOOP;
  END LOOP;
END $seed$;
