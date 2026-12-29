# Bolt Companion

Under **Arena → My Arena**, signed-in players can request a short study plan, a practice question or coaching chat. Chat and practice use up to four recent exchanges. This per-account memory and the selected coaching style stay in the current tab for 15 minutes of inactivity. Clear memory resets the conversation and restores any account defaults. Practice does not submit a score. After answering a text question, players can request an explanation of the answer key. Media questions stay in manual review.

The server uses the same BrainBoltAiService provider selection as the quiz generator. Set the server's existing Supabase URL, publishable key and service role key, and provide AWS credentials through the SDK credential chain. Use BRAINBOLT_BEDROCK_REGION for the Bedrock region. The default adapter uses DeepSeek R1 via InvokeModel. For V3.2 use BRAINBOLT_AI_PROVIDER=bedrock-deepseek-v3 and BRAINBOLT_AI_MODEL=deepseek.v3.2. Keep AWS credentials and service keys out of client variables.

## Cost and privacy

- Supabase verifies the session before the server accepts a request. The companion cannot write quizzes or game results.
- A request sends bounded quiz text or the selected topic, a short performance summary and relevant chat content. No profile ID is included in the model prompt. Treat model answers as suggestions.
- The server reserves a row in ai_usage_log before inference. Each account has 12 Bolt credits per rolling hour with a 10-second cooldown between attempts. Each uncached inference attempt costs one credit, including failed attempts. Concurrent requests near the limit can consume slots without generating a response. The existing AI kill switch pauses new requests.
- Each call allows up to 1,200 output tokens. Usage records under ai.bolt_coach contain model, timing, token counts and estimated cost, without prompt text. Plans and explanations can be reused for five minutes from the browser query cache. The preferred coaching goal stays on the device.
- Recommendations, recall hints and review work without Bedrock. Guests can use on-device explanations in supported browsers.

## Deployment check

Sign in with a test player, request a study plan and submit one practice answer. Check for new successful ai.bolt_coach rows with the expected model. Repeating the same plan immediately should not create a second row. Confirm that a guest can still finish a quiz and review missed questions.

## Phase 20 — Interface and contextual actions

Open **Ask Bolt AI** from My Arena or **Warm up with Bolt AI** from a playable quiz. The warm-up uses the title and, for returning players, available best accuracy. It never loads the upcoming question bank. During play, coaching is available only after the answer is revealed. The review deck also offers explanations after reveal. Audio and image prompts retain manual review.

Opening the panel reads the balance without starting inference. Selecting an action sends a request immediately. A missed practice question offers a breakdown or memory tip. A correct one offers a deeper explanation. Follow-up chips leave typed drafts alone. Open the style and memory controls above the composer to change tone or clear exchanges.

## Phase 21 — Memory and performance

Open the style and memory controls in Bolt to choose a learning focus and save your preferred style across devices. The next-reply buttons adjust the current conversation without another AI call. The private account record holds only the style, focus and result-sharing choice. Saving with result sharing turned off after it was on clears the current chat. Forget preferences and chat deletes the account record and clears this tab. Neither action deletes quiz results or the local Arena goal.

My Arena calculates insights locally from solo results. Recent accuracy averages up to five attempts and compares consecutive groups of five only after ten valid runs. Topic scores use the latest attempt on each of the last 20 distinct matching quizzes, with at least two different quizzes per category. The highest category at or above 80% is highlighted as strong. The lowest category below 80% links to its lowest-scoring quiz. These thresholds are coaching suggestions.

Result summaries are opt-in. With permission, My Arena includes its summary and pre-game coaching uses best and latest accuracy where available. Players can inspect the summary in the panel. Conversation history is never synced to the preferences table.

## Agreed Bolt AI sequence

| Phase | Scope | Priority |
| --- | --- | --- |
| 20 | Bolt AI interface redesign and contextual actions | Critical |
| 21 | Memory, personalisation and performance intelligence | Critical |
| 22 | Bolt AI Studio and conversational slide editing | Critical |
| 23 | Document uploads and knowledge retrieval | High |
| 24 | Adaptive challenges and personal training | High |
| 25 | Humans vs AI 2.0 | High |
| 26 | Bolt Newsroom and automated Spotlight drafts | High |
| 27 | AI Host and voice commentary | Medium |
| 28 | Advanced model routing, monetisation and cost analytics | High |
| 29 | BrainBolt Bench and AI evaluation infrastructure | Strategic |

## Phase 22 — Bolt AI Studio

Open **Bolt AI Studio** on an expanded quiz question or a generated draft slide. Ask for a change, then refine the preview with a follow-up such as “Keep that wording and give players 30 seconds.” The current preview and up to four exchanges provide context. Quick actions fill the composer and sending starts the request.

- Switch between **Original** and **Preview** to check wording, settings and answers. Highlighted fields have changed.
- **Apply to draft** updates the unsaved review. Use the existing Add to Quiz action to insert it. **Apply to slide** writes changed fields on the existing question and checks the original text, choices, correct index, type, timer and points in the same update.
- **Discard** drops the proposal. **Undo last edit** restores the previous version while the slide editor remains mounted. Conversations and undo history are local to that editor instance.
- All ten question types support wording and timer edits. Scored questions support base points. Multiple-choice variants also support distractor edits. Review accuracy before applying. The answer key, media, sequence, type, section and playability are protected. Use the manual editor for those changes.

Studio uses the quiz generation permission and existing AI pause switch. It reserves one of 30 Studio requests per account per rolling hour before generation. Failed attempts can use a slot. Usage appears under question regeneration with prompt version `bolt_studio_v1`. No schema migration is needed. Requests include slide text, answer details, settings and recent edit exchanges. Media URLs, raw files and account IDs are excluded from the model prompt.
