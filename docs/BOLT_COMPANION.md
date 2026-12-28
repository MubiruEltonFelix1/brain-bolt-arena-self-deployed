# Bolt Companion

Under **Arena → My Arena**, signed-in players can request a short study plan, a practice question or coaching chat. Chat and practice use up to four recent exchanges. This per-account memory and the selected coaching style stay in the current tab for 15 minutes of inactivity. Clear memory resets both. Practice does not submit a score. After answering a text question, players can request an explanation of the answer key. Media questions stay in manual review.

The server uses the same BrainBoltAiService provider selection as the quiz generator. Set the server's existing Supabase URL, publishable key and service role key, and provide AWS credentials through the SDK credential chain. Use BRAINBOLT_BEDROCK_REGION for the Bedrock region. The default adapter uses DeepSeek R1 via InvokeModel. For V3.2 use BRAINBOLT_AI_PROVIDER=bedrock-deepseek-v3 and BRAINBOLT_AI_MODEL=deepseek.v3.2. Keep AWS credentials and service keys out of client variables.

## Cost and privacy

- Supabase verifies the session before the server accepts a request. The companion cannot write quizzes or game results.
- A request sends bounded quiz text or the selected topic, a short performance summary and relevant chat content. No profile ID is included in the model prompt. Treat model answers as suggestions.
- The server reserves a row in ai_usage_log before inference. Each account has 12 Bolt credits per rolling hour with a 10-second cooldown between attempts. Each uncached inference attempt costs one credit, including failed attempts. Concurrent requests near the limit can consume slots without generating a response. The existing AI kill switch pauses new requests.
- Each call allows up to 1,200 output tokens. Usage records under ai.bolt_coach contain model, timing, token counts and estimated cost, without prompt text. Plans and explanations can be reused for five minutes from the browser query cache. The preferred coaching goal stays on the device.
- Recommendations, recall hints and review work without Bedrock. Guests can use on-device explanations in supported browsers.

## Deployment check

Sign in with a test player, request a study plan and submit one practice answer. Check for new successful ai.bolt_coach rows with the expected model. Repeating the same plan immediately should not create a second row. Confirm that a guest can still finish a quiz and review missed questions.
