# Run the date test with promptfoo

360 questions, 15 synthetic customers, rule-based scoring, no judge model. Needs Node.js and Python 3.

```bash
cd promptfoo
npx promptfoo@latest eval --filter-first-n 24   # 24 questions, one customer
npx promptfoo@latest eval                       # all 360
```

Change the model on the `providers` line of `promptfooconfig.yaml`. `gpt-4.1-mini` is only the model this folder was checked with; OpenAI has announced it leaves its API on 2027-01-14.

promptfoo exits with code 100 when any question is answered wrong. That is its normal behaviour for a failed test, not a crash.

The config gives the model the customer's whole history in the prompt, so it tests the model, not a memory system. To test a memory system, point `providers` at an HTTP endpoint that calls it.

Two of the three counting questions are ambiguous, so report the `count` type separately. The same questions are at https://huggingface.co/datasets/belcore/ai-memory-date-test.
