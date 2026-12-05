'use strict';
// Connect your memory system here. Copy this file, fill in the three functions,
// and pass the copy with --adapter. The runner never shows your adapter the
// reference answers or the evidence labels.
//
//   reset({ customer })                  start a fresh, empty memory for one customer
//   ingest({ customer, session })        called once per session, oldest first.
//                                        session = { id, date: 'YYYY-MM-DD', turns: [{ id, role, content }] }
//   answer({ customer, question, date }) return a short plain-text answer, or "unknown".
//                                        date is the day the question is asked ('YYYY-MM-DD').
//
// All three may be async. Keep answers short: the scorer expects the value
// itself ("Asheville", "3"), and an answer that also names an old value is
// counted separately from a clean correct answer.

module.exports = {
  name: 'unknown',
  async reset({ customer }) {},
  async ingest({ customer, session }) {},
  async answer({ customer, question, date }) {
    return 'unknown';
  },
};
