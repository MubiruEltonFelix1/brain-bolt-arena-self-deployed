# Bolt AI Lab

Open **Admin → AI Lab** at `/admin?section=ai-lab`. The Lab uses standalone prompts and does not change the production Companion or quiz generator. Use fictional examples. The Lab saves test metadata only. Account-level AWS invocation logging may retain request content separately.

## First comparison

1. Check AWS access. The catalog check sends no inference requests. Unknown may indicate missing permissions. A positive result does not guarantee invocation access.
2. Start with Nova Lite and GPT-OSS 20B. Auto allows 2,048 output tokens for GPT-OSS (including reasoning) and 512 for other models. Pick a numeric limit for an equal budget in tokens across candidates. Check the estimated charge and reservation, then click **Run comparison**. This sends a separate paid request per selected model.
3. Check the facts and distractors yourself. The quiz check validates the Companion practice format only. Uganda and reasoning use exact matches. Edited prompts, coaching and Luganda need manual review.
4. Compare latency, token counts and spend. A Markdown label means the enclosed JSON passed validation. A truncated reply hit the output ceiling and can incur charges even without final text. The Lab never retries automatically. Recent tests show the last 30 model calls. Copy any replies you need before leaving.
5. Under **Shared Lab settings**, save your current model group for the selected task, disable models or lower the ceiling. Settings apply across admins. Setting zero pauses new comparisons.

## Operations

Apply [the migration](../supabase/migrations/20261231150000_ai_lab.sql) before deploying. Use existing server-side Supabase and AWS credentials. Grant the server role `bedrock:InvokeModel` on allowed models and applicable inference profiles and destinations, plus `bedrock:GetFoundationModelAvailability` for the optional catalog check. The Lab calls us-east-1. Nova 2 Lite uses a US inference profile.

The lifetime ceiling is $25 across admins. Production and other AWS services can draw from the same credit balance. Track those separately through AWS Billing. Review [rates](../src/lib/ai/lab.ts) against the [AWS regional price list](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonBedrock/current/us-east-1/index.json) when prices change. Each amount is rounded up to whole microdollars.

A database lock serializes reservations. Each comparison holds 8,192 input tokens per model plus its output limit against a 4,000-byte prompt maximum. The global cooldown is ten seconds. The AI Usage kill switch also blocks new comparisons. Each invocation has a 20-second abort signal and no automatic retries. Missing usage stays reserved. Check AWS records before manually reconciling any unknown charges. Never clear the ledger to restore capacity.

Run `bun test src/lib/ai/lab.test.ts` for offline checks. Run [SQL checks](../supabase/tests/ai_lab.sql) only in a disposable test database after migrations.
