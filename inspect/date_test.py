"""AI Memory Date Test as an Inspect task.

Run the reference setting (the whole conversation history in the prompt):
    inspect eval date_test.py --model openai/gpt-4.1-mini
Try one customer first:
    inspect eval date_test.py -T customers=A --model openai/gpt-4.1-mini

To test a memory system instead of a model, replace the solver with one that
feeds that customer's sessions to your system in date order and writes its answer
to `state.output.completion`. The customer id is in `state.metadata["customer"]`;
the sessions are in sessions.jsonl of the Hugging Face dataset (see README.md).
"""
import json
from pathlib import Path

from inspect_ai import Task, task
from inspect_ai.dataset import MemoryDataset, Sample
from inspect_ai.scorer import CORRECT, INCORRECT, Score, Target, accuracy, grouped, scorer, stderr
from inspect_ai.solver import TaskState, generate, system_message

from grade import grade

SYSTEM = (
    "You answer a question about the user using only the conversation history provided. "
    "The history is everything known about this user. If the user said different things at "
    "different times, the more recent statement is correct. Answer in as few words as possible, "
    "with no explanation. If the history does not contain the answer, reply exactly: unknown"
)
DATA = Path(__file__).parent / "questions.jsonl"


def _samples(customers: str | None):
    keep = set(customers.split(",")) if customers else None
    for line in DATA.read_text().splitlines():
        r = json.loads(line)
        if keep and r["customer"] not in keep:
            continue
        yield Sample(
            id=r["qid"],
            input=f"Conversation history:\n{r['history']}\n\nQuestion: {r['question']}",
            target=r["key"],
            metadata={"type": r["type"], "customer": r["customer"]},
        )


@scorer(metrics=[grouped(accuracy(), "type"), stderr()])
def date_test_scorer():
    async def score(state: TaskState, target: Target) -> Score:
        answer = state.output.completion
        return Score(value=CORRECT if grade(target.text, answer) else INCORRECT, answer=answer)
    return score


@task
def date_test(customers: str | None = None) -> Task:
    return Task(
        dataset=MemoryDataset(list(_samples(customers))),
        solver=[system_message(SYSTEM), generate()],
        scorer=date_test_scorer(),
    )
