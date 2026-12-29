[![BrainBolt — Live quizzes and solo challenges](docs/brainbolt-header.svg)](https://brain-bolt-arena-self-deployed.vercel.app)

<p align="center">
  <a href="https://brain-bolt-arena-self-deployed.vercel.app/"><strong>Join with a PIN</strong></a> ·
  <a href="https://brain-bolt-arena-self-deployed.vercel.app/arena"><strong>Explore Arena</strong></a> ·
  <a href="https://brain-bolt-arena-self-deployed.vercel.app/create"><strong>Create a quiz</strong></a> ·
  <a href="#local-development">Run locally</a>
</p>

**BrainBolt** is a browser-based quiz platform. Run a live game on a shared screen while players answer on their phones, or take on a solo challenge in Arena and see how your score compares.

## Pick a challenge

| [![Chess pieces facing off](public/arena/editorial/knight.webp)](https://brain-bolt-arena-self-deployed.vercel.app/arena/bb110000-0000-4000-8000-000000000001) | [![Formula 1 car on track](public/arena/editorial/pole.webp)](https://brain-bolt-arena-self-deployed.vercel.app/arena/bb110000-0000-4000-8000-000000000003) | [![Brooklyn Bridge at night](public/arena/editorial/web.webp)](https://brain-bolt-arena-self-deployed.vercel.app/arena/bb110000-0000-4000-8000-000000000002) |
| :--- | :--- | :--- |
| [**How Well Do You Know Chess?**](https://brain-bolt-arena-self-deployed.vercel.app/arena/bb110000-0000-4000-8000-000000000001) | [**Formula 1 · Last Lap Legends**](https://brain-bolt-arena-self-deployed.vercel.app/arena/bb110000-0000-4000-8000-000000000003) | [**Spider-Man · Avengers Challenge**](https://brain-bolt-arena-self-deployed.vercel.app/arena/bb110000-0000-4000-8000-000000000002) |
| Spot a fork and escape a four-move trap. | Read the flags and time your pit stop. | Recall the suits, spells and team-ups. |

You can play as a guest. At the finish, check your score, see what percentage of other players you beat when comparison data is available, and share a result card. **Sign in from the results screen** to save a guest run.

## Host your first game

1. **Build a round.** Open [Create](https://brain-bolt-arena-self-deployed.vercel.app/create) with a host account. Write questions, import a CSV using the editor template, or review a draft from BrainBolt AI.
2. **Open the lobby.** Start a session and put the host screen on a projector. Players scan the QR code or enter the PIN on their phones. Watch the crew gather on BrainBolt Island.
3. **Run the room.** Follow the answer count, give players extra time, or reveal the answer. In Confidence Level games, players choose how sure they are after selecting an answer.
4. **Finish on the podium.** Review the results together. For a recurring competition, [use a league](https://brain-bolt-arena-self-deployed.vercel.app/leagues) to carry standings across sessions.

### Mix up the questions

The [question registry](src/lib/question-registry.ts) defines ten formats. Here’s how a motorsport round could use them.

| Player action | Formats | Example prompt |
| --- | --- | --- |
| Choose an answer | Multiple choice, image choice, true or false | Which flag ends the race? |
| Identify a clue | Image reveal, audio | Which circuit is appearing behind the tiles? |
| Enter an answer | Number, typed response | How many points does the race winner earn? |
| Arrange or locate | Ordering, map pin | Put the pit stop steps in order, or pin Monza on a map. |
| Give feedback | Feedback | Which strategy would you try next time? |

## Local development

The app uses React 19, TypeScript, TanStack Start, Vite and Tailwind CSS. Supabase provides Postgres, authentication and realtime updates. The [Nitro build](vite.config.ts) targets Vercel.

### 1. Install the app

Use Node.js 22.12+ and npm. Install [Bun](https://bun.sh/) for the unit tests.

```sh
git clone https://github.com/MubiruEltonFelix1/brain-bolt-arena-self-deployed.git
cd brain-bolt-arena-self-deployed
npm install
```

### 2. Connect a development database

Use a separate Supabase project with the BrainBolt schema and access policies in place. Create `.env.local` in the repository root and replace the placeholders.

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_ONLY_KEY
```

> [!WARNING]
> Vite exposes `VITE_` variables to browsers. Keep the service role key and AI provider credentials server-side. Never commit real keys.

For an existing database, review the [migration history](supabase/migrations) before applying changes. With `DATABASE_URL` set in your shell, `bun scripts/check-migrations.mjs` checks schema markers without writing to the database. Review pending entries individually, especially migrations that publish quiz content.

### 3. Start and verify

```sh
npm run dev
```

Open the URL printed by Vite. To try both sides of a game, launch a session as a host and join with the PIN in a private browser window.

| Command | Purpose |
| --- | --- |
| `npm test` | Run the Bun test suite |
| `npm run lint` | Check the code with ESLint |
| `npm run build` | Build the production app |
| `npm run test:e2e` | Exercise the guest result flow with Playwright |

The [end-to-end tests](playwright.config.ts) create and clean up real accounts and game records. Use a disposable test project and install Chromium with `npx playwright install chromium` first.

## Developer guide

| Working on | Start here |
| --- | --- |
| Arena and results | [Discovery](src/routes/arena.index.tsx) · [Solo play](src/routes/arena.$quizId.play.tsx) · [Guest result claims](docs/PHASE_9F_RESULTS_PODIUM_AND_GUEST_CONVERSION.md) |
| Live games | [Host controls](src/routes/host.$sessionId.tsx) · [Lobby components](src/components/lobby) · [Join batching](src/lib/lobby-joins.ts) |
| Quiz creation | [Editor](src/routes/quizzes.$id.tsx) · [Question wording](src/lib/question-presentation.ts) · [AI architecture](docs/BRAINBOLT_AI_ARCHITECTURE.md) |
| Model comparison | [Bolt AI Lab](docs/ai-lab.md) |
| Permissions and data | [Capability model](docs/CAPABILITY_MODEL.md) · [Supabase integration](src/integrations/supabase) · [Migration checks](scripts/migration-markers.mjs) |

When contributing a gameplay change, include the steps to reproduce it, the player and host views it affects, and the checks you ran. For layout changes, include a phone screenshot and a desktop screenshot.
