from grade import grade


def get_assert(output, context):
    ok = grade(context["vars"]["key"], str(output))
    return {"pass": ok, "score": 1 if ok else 0, "reason": context["vars"]["type"]}
