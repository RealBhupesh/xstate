import { createStore } from '../src/index.ts';
import {
  persist,
  rehydrateStore,
  type PersistOptions,
  type StateStorage
} from '../src/persist.ts';
import { reset } from '../src/reset.ts';
import { undoRedo } from '../src/undo.ts';

function createMemoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (name: string) => items.get(name) ?? null,
    setItem: (name: string, value: string) => void items.set(name, value),
    removeItem: (name: string) => void items.delete(name)
  };
}

function createCounter() {
  return createStore({
    context: { count: 0 },
    on: {
      inc: (context) => ({ count: context.count + 1 }),
      add: (context, event: { by: number }) => ({
        count: context.count + event.by
      })
    }
  });
}

const count = (store: { getSnapshot: () => { context: { count: number } } }) =>
  store.getSnapshot().context.count;

describe.each(['snapshot', 'event'] as const)(
  'extensions composed with persist (%s strategy)',
  (strategy) => {
    const optionsFor = (storage: StateStorage) =>
      ({ name: 'counter', storage, strategy }) as PersistOptions<{
        count: number;
      }>;

    it('resets to the initial context instead of the saved context', () => {
      const storage = createMemoryStorage();
      const saved = createCounter().with(persist(optionsFor(storage)));
      saved.trigger.add({ by: 5 });

      const to = vi.fn((initial: { count: number }) => initial);
      const store = createCounter()
        .with(persist(optionsFor(storage)))
        .with(reset({ to }));
      expect(count(store)).toBe(5);

      store.trigger.inc();
      store.trigger.reset();

      expect(count(store)).toBe(0);
      expect(to).toHaveBeenCalledWith({ count: 0 }, { count: 6 });
    });

    it('resets to the initial context after rehydrating', async () => {
      const storage = createMemoryStorage();
      const store = createCounter()
        .with(persist(optionsFor(storage)))
        .with(reset());
      store.trigger.add({ by: 5 });
      await rehydrateStore(store);
      expect(count(store)).toBe(5);

      store.trigger.reset();

      expect(count(store)).toBe(0);
    });

    it('does not read storage when resetting or undoing', () => {
      const storage = createMemoryStorage();
      const store = createCounter()
        .with(persist(optionsFor(storage)))
        .with(undoRedo())
        .with(reset());
      store.trigger.inc();
      const getItem = vi.spyOn(storage, 'getItem');

      store.trigger.undo();
      store.trigger.reset();

      expect(getItem).not.toHaveBeenCalled();
    });

    it.each(['persist-first', 'undo-first'] as const)(
      'undoes back to the restored context (%s)',
      (order) => {
        const storage = createMemoryStorage();
        const create = () =>
          order === 'persist-first'
            ? createCounter()
                .with(persist(optionsFor(storage)))
                .with(undoRedo())
            : createCounter()
                .with(undoRedo())
                .with(persist(optionsFor(storage)));
        create().trigger.add({ by: 5 });

        const store = create();
        expect(count(store)).toBe(5);
        store.trigger.inc();
        store.trigger.inc();
        store.trigger.undo();
        expect(count(store)).toBe(6);
        store.trigger.undo();
        expect(count(store)).toBe(5);
        store.trigger.redo();
        expect(count(store)).toBe(6);
        store.trigger.undo();
        expect(count(store)).toBe(5);
      }
    );

    it('keeps saving events sent after an undo', () => {
      const storage = createMemoryStorage();
      const store = createCounter()
        .with(persist(optionsFor(storage)))
        .with(undoRedo());
      store.trigger.inc();
      store.trigger.inc();
      store.trigger.undo();
      store.trigger.add({ by: 10 });

      expect(count(store)).toBe(11);
      expect(count(createCounter().with(persist(optionsFor(storage))))).toBe(
        11
      );
    });

    it('saves events from a store extended after its base store wrote', () => {
      const storage = createMemoryStorage();
      const base = createCounter().with(persist(optionsFor(storage)));
      base.trigger.inc();
      base.trigger.inc();

      const store = base.with(reset());
      store.trigger.inc();

      expect(count(createCounter().with(persist(optionsFor(storage))))).toBe(3);
    });
  }
);

it('undoes from the maxEvents checkpoint after a reload', () => {
  const storage = createMemoryStorage();
  const create = () =>
    createCounter()
      .with(undoRedo())
      .with(
        persist({ name: 'counter', storage, strategy: 'event', maxEvents: 1 })
      );
  const saved = create();
  saved.trigger.add({ by: 5 });
  saved.trigger.inc();

  const store = create();
  expect(count(store)).toBe(6);
  store.trigger.undo();
  expect(count(store)).toBe(5);
});

it('keeps state from skipped events that ran before the undone event', () => {
  const store = createCounter().with(
    undoRedo({ skipEvent: (event) => event.type === 'add' })
  );
  store.trigger.add({ by: 5 });
  store.trigger.inc();
  store.trigger.undo();
  expect(count(store)).toBe(5);
});
