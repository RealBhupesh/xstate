---
'@xstate/store': patch
---

Fixed `undoRedo` and `reset` on stores that use `persist`:

- With the default event strategy, `undo` now returns to the state before the undone event. Previously, undoing after a reload discarded the saved context, or replayed events on top of it.
- `reset` now restores the store's initial context. Previously, when applied after `persist`, it restored the saved context.
- Events sent after an `undo`, or sent to a store extended with `.with(...)` after its base store had already saved, are now written to storage. Previously, some of these writes were skipped.

```ts
const store = createStore({
  context: { count: 0 },
  on: { inc: (context) => ({ count: context.count + 1 }) }
})
  .with(undoRedo())
  .with(persist({ name: 'counter' }));

// After a reload that restored `{ count: 5 }`:
store.trigger.inc(); // 6
store.trigger.undo(); // 5 (previously 0)
```
