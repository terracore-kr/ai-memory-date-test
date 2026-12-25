# Run the date test with Inspect

360 questions, 15 synthetic customers, rule-based scoring, no judge model.

```bash
pip install inspect-ai openai
cd inspect
inspect eval date_test.py -T customers=A --model openai/gpt-4.1-mini   # 24 questions, one customer
inspect eval date_test.py --model openai/gpt-4.1-mini                  # all 360
```

Put any model Inspect supports after `--model`. `gpt-4.1-mini` is only the model this folder was checked with; OpenAI has announced it leaves its API on 2027-01-14.

The task gives the model the customer's whole history in the prompt, so it tests the model, not a memory system. To test a memory system, replace the solver; the note at the top of `date_test.py` says how. Sessions split by date are in `sessions.jsonl` at https://huggingface.co/datasets/belcore/ai-memory-date-test.

Accuracy is reported per question type and overall. Two of the three counting questions are ambiguous, so report the `count` row separately.
