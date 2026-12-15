---
"xstate": patch
---

Ignore `always` on final states. Final states are inert and take no transitions, so an eventless transition declared on one is no longer taken. Previously it ran, which re-entered sibling states before the parent completed.
