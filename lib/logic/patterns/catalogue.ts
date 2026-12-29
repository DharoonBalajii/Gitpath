/**
 * The ideas that most code logic is built from, in plain words.
 *
 * Each one has an example that really runs, and LeetCode problems that use the same idea.
 * LeetCode has little about what breaks in real apps, so for those ideas there's something
 * to try in an app of your own as well.
 *
 * The examples are followed and turned into questions by `pnpm patterns:build`, so run that
 * after changing one. A test fails if you forget.
 *
 * Problem titles and links are in problems.ts. The words here are Gitpath's own.
 */

import type { LineColor } from '../../line/colors';

export interface Family {
  id: FamilyId;
  name: string;
  /** Its colour on the map of ideas */
  line: LineColor;
  /** A few words before its ideas, for a family that isn't about algorithms */
  intro?: string;
  /** What a chapter about functions of theirs is called, if the name would sound as if something was wrong with them */
  chapter?: { title: string; description: string };
}

export type FamilyId = 'lists' | 'loops' | 'decisions' | 'branching' | 'memory' | 'apps';

export const FAMILIES: readonly Family[] = [
  { id: 'lists', name: 'Lists and lookups', line: 'yellow' },
  { id: 'loops', name: 'Clever loops', line: 'tomato' },
  { id: 'decisions', name: 'Decisions and text', line: 'sky' },
  { id: 'branching', name: 'Branching out', line: 'green' },
  { id: 'memory', name: 'Time and memory', line: 'orchid' },
  {
    id: 'apps',
    name: 'What breaks in real apps',
    line: 'rose',
    intro: 'An app can get every algorithm right and still charge somebody twice, or show them another person’s notes. This is what to look for in code that AI wrote for you.',
    chapter: { title: 'Ready for the real world', description: 'Functions in this project that deal with what breaks in real apps.' },
  },
];

interface PatternShape {
  id: string;
  family: FamilyId;
  name: string;
  /** What it does, in a few words that finish the sentence "This code…" */
  does: string;
  /** What it is */
  what: string;
  /** How to recognise it in code you didn't write */
  spot: string;
  /** Why someone would do it this way */
  why: string;
  /** How the work grows as the input does */
  cost: string;
  /** The mistake people, and AI, make most with it */
  pitfall: string;
  example: {
    code: string;
    samples: readonly {
      call: string;
      label: string;
      /** Wrong answers for "what does this return?" that say more than the ones made automatically */
      wrong?: readonly { text: string; note: string }[];
    }[];
    /** A mistake that's easy to make here, for a question about what happens then */
    mistake?: {
      /** The line that's forgotten */
      line: string;
      /** What's there instead, if it isn't left out altogether */
      instead?: string;
      /** What that means for the people who use the app */
      meaning: string;
    };
  };
  /** LeetCode problems that use it, easiest first, and what each has to do with the idea. There may be none. */
  problems: readonly (readonly [number: number, link: string])[];
  /** How to find out whether an app of their own deals with it */
  tryIt?: string;
}

const patterns = [
  /* ── Lists and lookups ──────────────────────────────────────────── */
  {
    id: 'lookup-table',
    family: 'lists',
    name: 'Lookup table',
    does: 'puts things in a table first, so each one can be found in a single step',
    what: 'Go through a list once and file every item under its key. After that, finding one is a single step instead of a search.',
    spot: 'A Map or an object is filled in one loop, and read with a key in another.',
    why: 'Searching a list of 1,000 users for each of 1,000 posts is a million checks. With a table it’s about 2,000 steps.',
    cost: 'One pass to build the table and one step per lookup, in exchange for some memory.',
    pitfall: 'Forgetting that a key might not be there. The lookup gives `undefined`, and the crash comes a line or two later.',
    example: {
      code: `function addAuthors(posts, users) {
  const userById = new Map();
  for (const user of users) {
    userById.set(user.id, user);
  }
  const names = [];
  for (const post of posts) {
    const author = userById.get(post.by);
    names.push(author ? author.name : "unknown");
  }
  return names;
}`,
      samples: [
        {
          call: 'addAuthors([{ by: 2 }, { by: 1 }, { by: 2 }], [{ id: 1, name: "Ana" }, { id: 2, name: "Bo" }])',
          label: 'Every author is known',
        },
        { call: 'addAuthors([{ by: 1 }, { by: 9 }], [{ id: 1, name: "Ana" }])', label: 'One author is missing' },
      ],
    },
    problems: [
      [1, 'Look up the number that would complete the pair, instead of checking every pair'],
      [205, 'Remember which letter stands for which'],
      [290, 'The same idea with whole words, in both directions'],
      [146, 'A table that also has to know what was used last'],
    ],
  },
  {
    id: 'counting',
    family: 'lists',
    name: 'Counting',
    does: 'keeps a tally for each different thing it sees',
    what: 'Keep one number per kind of thing, and add one to it each time that thing turns up.',
    spot: 'Something like `counts[x] = (counts[x] ?? 0) + 1` in a loop.',
    why: 'One pass gives you every count at once. Counting each thing separately means going through the list again and again.',
    cost: 'One step per item, and one number kept per different item.',
    pitfall: 'The first time a thing turns up it has no count yet. Leave out the `?? 0` and you get `NaN`.',
    example: {
      code: `function countVotes(votes) {
  const counts = {};
  for (const name of votes) {
    counts[name] = (counts[name] ?? 0) + 1;
  }
  return counts;
}`,
      samples: [
        { call: 'countVotes(["tea", "cake", "tea"])', label: 'One thing turns up twice' },
        { call: 'countVotes(["tea", "tea", "tea", "pie"])', label: 'One thing keeps coming back' },
      ],
    },
    problems: [
      [242, 'Two words are anagrams when their letter counts match'],
      [383, 'Count what you have, then take away what you need'],
      [387, 'Count every letter first, then look for the first with a count of one'],
      [347, 'Count first, then pick the biggest counts'],
    ],
  },
  {
    id: 'grouping',
    family: 'lists',
    name: 'Grouping',
    does: 'sorts things into buckets by something they have in common',
    what: 'Work out a key for each item, and put the item in the bucket with that key.',
    spot: 'A loop that makes an empty list the first time it sees a key, then pushes to it.',
    why: 'Pages often need “orders by day” or “files by folder”. One pass makes all the groups.',
    cost: 'One step per item. Everything is kept, just arranged differently.',
    pitfall: 'Pushing to a bucket that doesn’t exist yet. Someone has to make the empty list first.',
    example: {
      code: `function groupByDay(orders) {
  const groups = {};
  for (const order of orders) {
    if (!groups[order.day]) {
      groups[order.day] = [];
    }
    groups[order.day].push(order.item);
  }
  return groups;
}`,
      samples: [
        {
          call: 'groupByDay([{ day: "mon", item: "mug" }, { day: "tue", item: "pen" }, { day: "mon", item: "bag" }])',
          label: 'Two orders on the same day',
        },
        { call: 'groupByDay([{ day: "fri", item: "hat" }])', label: 'A single order' },
      ],
    },
    problems: [
      [2631, 'Write the grouping helper itself'],
      [49, 'The hard part is choosing a key that all anagrams share'],
      [1282, 'The key is the group size, and a full bucket starts a new one'],
    ],
  },
  {
    id: 'seen-set',
    family: 'lists',
    name: 'Seen before?',
    does: 'remembers what it has already seen',
    what: 'Keep a set of everything so far. Before handling an item, check whether it’s in there.',
    spot: 'A `Set` with a `has` and an `add` close together, often with a `continue` between them.',
    why: 'Asking a set “have I seen this?” takes one step, however much is in it. Asking a list means reading it.',
    cost: 'One step per item, and room to remember each different one.',
    pitfall: 'Checking after adding instead of before. Then everything looks as if it’s been seen.',
    example: {
      code: `function uniqueTags(tags) {
  const seen = new Set();
  const unique = [];
  for (const tag of tags) {
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(tag);
  }
  return unique;
}`,
      samples: [
        { call: 'uniqueTags(["CSS", "css", "JS"])', label: 'The same tag in two spellings' },
        { call: 'uniqueTags(["JS", "CSS", "js", "Go", "css"])', label: 'Two tags come back later' },
      ],
    },
    problems: [
      [217, 'Stop as soon as something has been seen'],
      [349, 'Put one list in a set and check the other against it'],
      [202, 'Seeing the same number again means you’re going in circles'],
      [128, 'With everything in a set, you can ask for the next number directly'],
    ],
  },
  {
    id: 'filter-and-map',
    family: 'lists',
    name: 'Filter and map',
    does: 'keeps the items it wants and turns each into something else',
    what: 'Filter keeps the items that pass a test. Map makes a new item out of each one. Neither changes the list you started with.',
    spot: '`.filter(…)` and `.map(…)`, often one after the other, or a list comprehension in Python.',
    why: 'Each step says one thing: which ones, then what to make of them. A single loop does both, but you have to read it all to know.',
    cost: 'One step per item for each filter or map.',
    pitfall: 'Mapping before filtering when the test needs something that the map throws away.',
    example: {
      code: `function priceTags(items, limit) {
  const cheap = items.filter((item) => item.price <= limit);
  const tags = cheap.map((item) => item.name + " " + item.price);
  return tags;
}`,
      samples: [
        {
          call: 'priceTags([{ name: "pen", price: 2 }, { name: "bag", price: 30 }, { name: "mug", price: 9 }], 9)',
          label: 'One item is right on the limit',
        },
        { call: 'priceTags([{ name: "bag", price: 30 }, { name: "hat", price: 12 }], 15)', label: 'The first is too expensive' },
      ],
    },
    problems: [
      [2635, 'Write map yourself'],
      [2634, 'Write filter yourself'],
      [2626, 'Write reduce, which both of the others can be built from'],
      [283, 'Filter in place: keep the order, but don’t make a new list'],
    ],
  },
  {
    id: 'custom-sort',
    family: 'lists',
    name: 'Sorting by a rule',
    does: 'puts things in order by a rule of its own',
    what: 'You give sort a function that looks at two items and says which goes first. Below zero means the first one.',
    spot: '`.sort((a, b) => …)`, or `key=` in Python.',
    why: 'The computer knows how to sort, but not that urgent tasks come first and older ones before newer ones.',
    cost: 'More than one pass: about 10 comparisons per item for 1,000 items, 20 per item for a million.',
    pitfall: 'In JavaScript, `sort` changes the list itself. Without a rule it also sorts numbers as text, so 10 comes before 9.',
    example: {
      code: `function toDoOrder(tasks) {
  const sorted = [...tasks].sort((a, b) => {
    if (a.urgent !== b.urgent) {
      return a.urgent ? -1 : 1;
    }
    return a.due - b.due;
  });
  return sorted.map((task) => task.name);
}`,
      samples: [
        {
          call: 'toDoOrder([{ name: "wash", urgent: false, due: 1 }, { name: "pay", urgent: true, due: 3 }])',
          label: 'Urgent beats due sooner',
        },
        {
          call: 'toDoOrder([{ name: "wash", urgent: false, due: 4 }, { name: "pay", urgent: true, due: 3 }, { name: "call", urgent: true, due: 2 }])',
          label: 'Two urgent ones, so the date decides',
        },
      ],
    },
    problems: [
      [2724, 'The rule is handed to you as a function'],
      [1122, 'The order comes from another list'],
      [973, 'Sort by a distance you work out first'],
      [179, 'The rule compares two ways of joining numbers'],
    ],
  },
  {
    id: 'merging-records',
    family: 'lists',
    name: 'Merging records',
    does: 'joins two sets of records that share an id',
    what: 'File one list under its ids, then go through the other. If an id is there already, combine the two records. If not, add it.',
    spot: 'A spread such as `{ ...old, ...changes }` next to a lookup by id. Databases call it an upsert.',
    why: 'New data comes in while old data is still around. This keeps one record per id and loses nothing.',
    cost: 'One pass over each list.',
    pitfall: 'The order of the spread. Whatever comes last wins, so `{ ...changes, ...old }` throws the changes away.',
    example: {
      code: `function mergeById(saved, changes) {
  const merged = new Map();
  for (const row of saved) {
    merged.set(row.id, row);
  }
  for (const row of changes) {
    const old = merged.get(row.id);
    merged.set(row.id, { ...old, ...row });
  }
  return [...merged.values()];
}`,
      samples: [
        {
          call: 'mergeById([{ id: 1, name: "Ana" }], [{ id: 1, age: 30 }, { id: 2, name: "Bo" }])',
          label: 'One change and one new record',
        },
        { call: 'mergeById([{ id: 1, name: "Ana", age: 29 }], [{ id: 1, age: 30 }])', label: 'Both have an age' },
      ],
    },
    problems: [
      [2570, 'Same id, add the values'],
      [2722, 'Same id, combine the objects, then sort'],
      [88, 'Merge two sorted lists without extra room'],
    ],
  },
  {
    id: 'chunking',
    family: 'lists',
    name: 'Splitting into chunks',
    does: 'cuts a long list into pieces of the same size',
    what: 'Jump through the list a whole piece at a time, and cut out one piece at each jump.',
    spot: 'A loop that goes up by a size, such as `i += size`, with a `slice` inside.',
    why: 'It’s how pages of results and batches of emails work: a few at a time instead of everything at once.',
    cost: 'Each item is copied once.',
    pitfall: 'The last piece is often shorter. Code that expects every piece to be full breaks there.',
    example: {
      code: `function toPages(items, size) {
  const pages = [];
  for (let start = 0; start < items.length; start += size) {
    pages.push(items.slice(start, start + size));
  }
  return pages;
}`,
      samples: [
        { call: 'toPages([1, 2, 3, 4, 5], 2)', label: 'The last page isn’t full' },
        { call: 'toPages([1, 2, 3, 4], 2)', label: 'It fits exactly' },
      ],
    },
    problems: [
      [2677, 'This exact helper'],
      [2138, 'Fill up the last piece so that it’s full'],
      [566, 'Pieces of a grid, cut to a different width'],
    ],
  },
  {
    id: 'top-few',
    family: 'lists',
    name: 'Keeping the top few',
    does: 'keeps only the best few as it goes',
    what: 'Keep a short list of the best so far. Add each new item, then drop the worst if the list has grown too long.',
    spot: 'A small sorted list or a heap with a check on its length. In Python, `heapq`. In Java, `PriorityQueue`.',
    why: 'For the top 3 of a million scores, you never need to hold or sort more than 4 of them.',
    cost: 'A little work per item, and room for only the few you keep.',
    pitfall: 'Dropping from the wrong end. To keep the biggest, it’s the smallest that has to go.',
    example: {
      code: `function topTwo(scores) {
  const top = [];
  for (const score of scores) {
    top.push(score);
    top.sort((a, b) => b - a);
    if (top.length > 2) {
      top.pop();
    }
  }
  return top;
}`,
      samples: [
        { call: 'topTwo([5, 9, 7])', label: 'The first score gets pushed out' },
        { call: 'topTwo([3, 8, 1, 6])', label: 'One score never gets in' },
      ],
    },
    problems: [
      [703, 'Keep the top few while new scores keep coming'],
      [1046, 'Keep taking out the two heaviest'],
      [215, 'Keep the top k, and the answer is the smallest of them'],
      [347, 'Count first, then keep the top k counts'],
    ],
  },

  /* ── Clever loops ───────────────────────────────────────────────── */
  {
    id: 'running-total',
    family: 'loops',
    name: 'Running total',
    does: 'adds things up as it goes',
    what: 'Start at zero, and add each item to what you have so far.',
    spot: 'A number set to 0 before a loop with `+=` inside, or a `reduce`.',
    why: 'You carry one number along instead of adding everything up again. Keep each total on the way, and you can also answer “how much from here to there?”',
    cost: 'One step per item, and one number to remember.',
    pitfall: 'Starting from the wrong value: 0 for adding, but 1 for multiplying.',
    example: {
      code: `function balances(changes) {
  let total = 0;
  const history = [];
  for (const change of changes) {
    total += change;
    history.push(total);
  }
  return history;
}`,
      samples: [
        { call: 'balances([10, -4, 6])', label: 'Money in, out and in again' },
        { call: 'balances([5, 5, -10, 3])', label: 'Back to nothing on the way' },
      ],
    },
    problems: [
      [1480, 'Exactly this, on a list of numbers'],
      [724, 'Compare the total on the left with what must be on the right'],
      [303, 'Keep every total, and any stretch is one subtraction'],
      [560, 'Running totals plus counting how often each one came up'],
    ],
  },
  {
    id: 'best-so-far',
    family: 'loops',
    name: 'Best so far',
    does: 'remembers the best it has seen on the way through',
    what: 'Keep the best answer so far. Compare each new one with it, and swap them if the new one is better.',
    spot: 'A variable called `best` or `max`, updated with `if (x > best)` or `Math.max`.',
    why: 'One pass finds the winner. Sorting the whole list just to take the first is more work.',
    cost: 'One step per item, and one value to remember.',
    pitfall: 'Starting `best` at 0 when everything could be below zero. Then the answer is a 0 that was never there.',
    example: {
      code: `function longestStreak(days) {
  let best = 0;
  let current = 0;
  for (const done of days) {
    if (done) {
      current++;
    } else {
      current = 0;
    }
    if (current > best) {
      best = current;
    }
  }
  return best;
}`,
      samples: [
        { call: 'longestStreak([true, true, false, true])', label: 'The streak breaks and starts again' },
        { call: 'longestStreak([false, true, true, true])', label: 'It’s still going at the end' },
      ],
    },
    problems: [
      [1732, 'Track the height as it changes, and the highest so far'],
      [485, 'The longest run of ones'],
      [121, 'Keep the lowest price so far and the best profit so far'],
      [53, 'Decide at each step: carry on, or start again from here?'],
    ],
  },
  {
    id: 'early-exit',
    family: 'loops',
    name: 'Search and stop',
    does: 'looks through things one by one and stops as soon as it finds what it wants',
    what: 'Check items in order. When one fits, return it right away and leave the rest unread.',
    spot: 'A `return` or a `break` inside a loop, or `find`, `some` and `every`.',
    why: 'There’s no point reading on once you know the answer.',
    cost: 'At best one step. At worst, when it isn’t there, every item.',
    pitfall: 'Putting the “not found” answer inside the loop. Then it gives up after the first item.',
    example: {
      code: `function findTable(tables, people) {
  for (let i = 0; i < tables.length; i++) {
    if (tables[i].taken) continue;
    if (tables[i].seats >= people) {
      return i;
    }
  }
  return -1;
}`,
      samples: [
        {
          call: 'findTable([{ seats: 6, taken: true }, { seats: 2 }, { seats: 4 }, { seats: 8 }], 4)',
          label: 'Two tables would do, and the first one wins',
        },
        { call: 'findTable([{ seats: 2 }, { seats: 4, taken: true }], 4)', label: 'Nothing fits' },
      ],
    },
    problems: [
      [1346, 'Stop at the first pair that works'],
      [28, 'Find where one text starts inside another'],
      [14, 'Stop at the first letter that doesn’t match'],
    ],
  },
  {
    id: 'nested-loops',
    family: 'loops',
    name: 'A loop in a loop',
    does: 'compares everything with everything else',
    what: 'For each item, go through the others. Starting the inner loop just after the outer one means each pair comes up once.',
    spot: 'One loop inside another, often with `j = i + 1`.',
    why: 'It’s the simplest way to compare pairs, and it’s fine for short lists.',
    cost: 'It grows fast: 10 items make 45 pairs, 1,000 items make about 500,000.',
    pitfall: 'Starting the inner loop at 0. Then everything gets compared with itself, and each pair comes up twice.',
    example: {
      code: `function findClashes(bookings) {
  const clashes = [];
  for (let i = 0; i < bookings.length; i++) {
    for (let j = i + 1; j < bookings.length; j++) {
      if (bookings[i].room === bookings[j].room) {
        clashes.push(bookings[i].name + "-" + bookings[j].name);
      }
    }
  }
  return clashes;
}`,
      samples: [
        {
          call: 'findClashes([{ name: "Ana", room: 1 }, { name: "Bo", room: 2 }, { name: "Cy", room: 1 }])',
          label: 'Two people booked the same room',
        },
        {
          call: 'findClashes([{ name: "Ana", room: 3 }, { name: "Bo", room: 3 }, { name: "Cy", room: 3 }])',
          label: 'Three people booked the same room',
        },
      ],
    },
    problems: [
      [1512, 'Count the pairs. Then try it without the second loop.'],
      [2824, 'Count pairs that pass a test'],
      [15, 'Three loops are too slow. Sort first and lose one.'],
    ],
  },
  {
    id: 'two-pointers',
    family: 'loops',
    name: 'Two pointers',
    does: 'walks through a list from two places at once',
    what: 'Keep two positions. Each step moves one or both of them, until they meet.',
    spot: 'Two indexes such as `left` and `right`, and a `while (left < right)`.',
    why: 'Checking every pair takes a loop in a loop. When each move rules something out, one pass is enough.',
    cost: 'One pass, since the two only ever move towards each other. Almost no memory.',
    pitfall: 'A path through the loop that moves neither of them. Then it never ends.',
    example: {
      code: `function isPalindrome(text) {
  let left = 0;
  let right = text.length - 1;
  while (left < right) {
    if (text[left] !== text[right]) {
      return false;
    }
    left++;
    right--;
  }
  return true;
}`,
      samples: [
        { call: 'isPalindrome("level")', label: 'The same both ways' },
        { call: 'isPalindrome("lemon")', label: 'It goes wrong in the middle' },
      ],
    },
    problems: [
      [344, 'Swap the two ends and move inwards'],
      [125, 'The same check, but skip spaces and punctuation'],
      [167, 'Too small? Move the left one. Too big? Move the right one.'],
      [11, 'Always move the shorter side, and work out why that’s safe'],
    ],
  },
  {
    id: 'sliding-window',
    family: 'loops',
    name: 'Sliding window',
    does: 'looks at a stretch of items and slides it along',
    what: 'Keep an answer for a stretch of neighbors. To move along, add the one that comes in and take away the one that drops out.',
    spot: 'Something is added at one end and removed at the other, often with `i - size`.',
    why: 'Two stretches next to each other are nearly the same. Adding all of it up again each time wastes most of the work.',
    cost: 'Each item comes in once and goes out once, however wide the window is.',
    pitfall: 'Taking away the wrong item when the window moves. It’s off by one more often than not.',
    example: {
      code: `function busiest(visits, size) {
  let sum = 0;
  let best = 0;
  for (let i = 0; i < visits.length; i++) {
    sum += visits[i];
    if (i >= size) {
      sum -= visits[i - size];
    }
    best = Math.max(best, sum);
  }
  return best;
}`,
      samples: [
        { call: 'busiest([2, 5, 1, 4], 2)', label: 'The busiest two hours in a row' },
        { call: 'busiest([1, 3, 2, 6, 1], 3)', label: 'Three hours in a row' },
      ],
    },
    problems: [
      [643, 'A window that stays the same size'],
      [219, 'A window of what you’ve seen lately'],
      [3, 'The window grows, and shrinks when a letter repeats'],
      [209, 'Shrink it for as long as it’s still enough'],
    ],
  },
  {
    id: 'binary-search',
    family: 'loops',
    name: 'Binary search',
    does: 'finds something in a sorted list by halving what’s left',
    what: 'Look in the middle. If it’s too small, forget the left half. If it’s too big, forget the right half. Repeat.',
    spot: '`low`, `high` and a `middle` worked out with a division by 2.',
    why: 'Each look throws away half of what’s left, so a million items take about 20 looks.',
    cost: 'Twice as many items cost only one more look. The list has to be sorted first.',
    pitfall: 'Off by one: `low = middle` instead of `middle + 1` can go round forever.',
    example: {
      code: `function findPrice(prices, target) {
  let low = 0;
  let high = prices.length - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    if (prices[middle] === target) {
      return middle;
    }
    if (prices[middle] < target) {
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return -1;
}`,
      samples: [
        { call: 'findPrice([2, 5, 8, 12, 16], 12)', label: 'It’s in the right half' },
        { call: 'findPrice([2, 5, 8, 12, 16], 6)', label: 'It isn’t there' },
      ],
    },
    problems: [
      [704, 'Exactly this'],
      [35, 'When it isn’t there, say where it would go'],
      [278, 'Search for the point where the answer changes'],
      [875, 'Nothing is sorted here except the possible answers'],
    ],
  },
  {
    id: 'ranges',
    family: 'loops',
    name: 'Overlapping ranges',
    does: 'works out which stretches of time or numbers touch or overlap',
    what: 'Sort the ranges by where they start. Then each one only has to be compared with the one before it.',
    spot: 'Things sorted by where they start, and a test against the end of the last one, such as `start <= last.end`.',
    why: 'Calendars and bookings need it. After sorting, one pass finds every overlap.',
    cost: 'One sort, then one pass.',
    pitfall: 'A short range inside a long one. Take the later of the two ends, not simply the new one.',
    example: {
      code: `function mergeMeetings(meetings) {
  const sorted = [...meetings].sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [start, end] of sorted) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }
  return merged;
}`,
      samples: [
        { call: 'mergeMeetings([[9, 10], [13, 14], [10, 11]])', label: 'One starts as another ends' },
        { call: 'mergeMeetings([[9, 12], [10, 11], [14, 15]])', label: 'One is inside another' },
      ],
    },
    problems: [
      [228, 'Neighboring numbers form a range'],
      [56, 'Exactly this'],
      [57, 'Fit one more in without sorting again'],
      [435, 'Which ones have to go so that none overlap?'],
    ],
  },
  {
    id: 'grid-walk',
    family: 'loops',
    name: 'Walking a grid',
    does: 'goes through rows and columns',
    what: 'One loop for the rows and one for the columns. To look at a square’s neighbors, go one step up, down, left and right.',
    spot: 'Two indexes used together, such as `grid[row][col]`.',
    why: 'Boards, seating plans, spreadsheets and images are all rows of columns.',
    cost: 'One step per square.',
    pitfall: 'Falling off the edge. At row 0 there’s no row above, so check before you look.',
    example: {
      code: `function countNear(grid, row, col) {
  let count = 0;
  for (let r = row - 1; r <= row + 1; r++) {
    for (let c = col - 1; c <= col + 1; c++) {
      if (r === row && c === col) continue;
      if (grid[r]?.[c] === 1) {
        count++;
      }
    }
  }
  return count;
}`,
      samples: [
        { call: 'countNear([[1, 0, 1], [0, 1, 0], [0, 0, 1]], 1, 1)', label: 'A square in the middle' },
        { call: 'countNear([[1, 1, 0], [1, 0, 0], [0, 0, 1]], 0, 0)', label: 'A square in the corner' },
      ],
    },
    problems: [
      [1672, 'Add up each row and keep the best'],
      [867, 'Rows become columns'],
      [289, 'Count the neighbors of every square, all at once'],
      [54, 'Walk it in a spiral, and watch the edges'],
    ],
  },
  {
    id: 'remainders',
    family: 'loops',
    name: 'Remainders and digits',
    does: 'takes a number apart with division and remainders',
    what: 'The remainder of a division gives you the last digit. Dividing removes it. Repeat until nothing is left.',
    spot: 'A `%` next to a division by the same number.',
    why: 'It’s how clocks, short links and “every third row” work.',
    cost: 'One step per digit, so even huge numbers are quick.',
    pitfall: 'The digits come out backwards, last one first. Put each new one in front.',
    example: {
      code: `function shortId(number) {
  const letters = "abcdef";
  let id = "";
  while (number > 0) {
    id = letters[number % 6] + id;
    number = Math.floor(number / 6);
  }
  return id;
}`,
      samples: [
        { call: 'shortId(9)', label: 'Two letters are enough' },
        { call: 'shortId(80)', label: 'Three letters' },
      ],
    },
    problems: [
      [1281, 'Take the digits off one at a time'],
      [258, 'Keep adding the digits up until one is left'],
      [9, 'Turn half of the number around'],
      [7, 'Turn all of it around, and watch out for the limit'],
    ],
  },

  /* ── Decisions and text ─────────────────────────────────────────── */
  {
    id: 'guard-clauses',
    family: 'decisions',
    name: 'Checks up front',
    does: 'deals with everything that could be wrong before doing the real work',
    what: 'Check for each problem first, and leave right away if there is one. Whatever is left can be trusted.',
    spot: 'A row of `if (…) return …;` lines at the top of a function.',
    why: 'The main code stays flat and easy to read, instead of sitting inside five nested ifs.',
    cost: 'Next to nothing. The order of the checks matters more than their number.',
    pitfall: 'The wrong order. Read `form.email.length` before checking that there is an email, and it crashes.',
    example: {
      code: `function checkSignup(form) {
  if (!form.email) return "Add your email";
  if (!form.email.includes("@")) return "That isn't an email";
  if (form.password.length < 8) return "Use a longer password";
  return "ok";
}`,
      samples: [
        { call: 'checkSignup({ email: "ana@site.com", password: "secret" })', label: 'The password has six characters' },
        { call: 'checkSignup({ email: "ana", password: "12345678" })', label: 'The email is wrong' },
      ],
    },
    problems: [
      [412, 'The order of the checks decides everything'],
      [2525, 'Work out a few facts first, then choose'],
      [13, 'One special case: a smaller letter before a bigger one'],
      [468, 'Lots of small checks, and every one can say no'],
    ],
  },
  {
    id: 'state-machine',
    family: 'decisions',
    name: 'States and moves',
    does: 'keeps track of what state something is in and which moves are allowed',
    what: 'Something is always in exactly one state. Each event moves it to another one, if that move is allowed.',
    spot: 'A `status` or `state` variable, and a table or a `switch` that says what comes next.',
    why: 'An order goes from paid to sent to delivered. Listing the moves that are allowed keeps it from ever going from sent back to unpaid.',
    cost: 'One step per event, and only the current state to remember.',
    pitfall: 'Forgetting about events that arrive at the wrong time. Decide what happens then, even if that’s nothing.',
    example: {
      code: `const NEXT = {
  draft: { submit: "review" },
  review: { approve: "live", reject: "draft" },
  live: { archive: "old" },
};

function follow(events) {
  let status = "draft";
  for (const event of events) {
    const next = NEXT[status]?.[event];
    if (next) {
      status = next;
    }
  }
  return status;
}`,
      samples: [
        { call: 'follow(["submit", "reject", "submit", "approve"])', label: 'Sent back once, then approved' },
        { call: 'follow(["approve", "submit"])', label: 'An event that comes too early' },
      ],
    },
    problems: [
      [1598, 'Your state is how deep you are'],
      [657, 'Your state is where you’re standing'],
      [1041, 'Your state is where you are and which way you face'],
      [8, 'Spaces, then a sign, then digits, then stop'],
    ],
  },
  {
    id: 'text-parsing',
    family: 'decisions',
    name: 'Taking text apart',
    does: 'cuts text into pieces it can use',
    what: 'Split the text where a certain character is, then deal with each piece on its own.',
    spot: '`split`, `indexOf` and `slice`, or a loop over the characters.',
    why: 'Web addresses, CSV files and what people type all arrive as text. Before you can use the parts, you have to find them.',
    cost: 'One step per character.',
    pitfall: 'Input that isn’t shaped the way you expect: nothing between two separators, or a separator inside a value.',
    example: {
      code: `function readQuery(query) {
  const result = {};
  for (const part of query.split("&")) {
    const at = part.indexOf("=");
    if (at === -1) {
      result[part] = true;
      continue;
    }
    result[part.slice(0, at)] = part.slice(at + 1);
  }
  return result;
}`,
      samples: [
        { call: 'readQuery("page=2&sort=new")', label: 'Two settings' },
        { call: 'readQuery("draft&tag=a=b")', label: 'No equals sign, and then two of them' },
      ],
    },
    problems: [
      [1678, 'Read it piece by piece and translate'],
      [929, 'Clean up each address before comparing'],
      [151, 'Split, turn around, and mind the extra spaces'],
      [165, 'Compare 1.10 and 1.9 part by part, as numbers'],
    ],
  },
  {
    id: 'stack',
    family: 'decisions',
    name: 'Stack: last in, first out',
    does: 'piles things up and always takes the newest one back first',
    what: 'Put things on top, and only ever take from the top. The most recent one is always the first to come back.',
    spot: 'A list used only with `push` and `pop`.',
    why: 'It fits anything nested, like brackets, tags or undo: the last one opened is the first one to close.',
    cost: 'One step each to put something on or take it off.',
    pitfall: 'Taking from an empty stack, or forgetting to check at the end that nothing is left on it.',
    example: {
      code: `function isBalanced(code) {
  const pairs = { ")": "(", "]": "[" };
  const open = [];
  for (const char of code) {
    if (char === "(" || char === "[") {
      open.push(char);
    } else if (pairs[char]) {
      if (open.pop() !== pairs[char]) {
        return false;
      }
    }
  }
  return open.length === 0;
}`,
      samples: [
        { call: 'isBalanced("a[(b)]")', label: 'Everything closes in the right order' },
        { call: 'isBalanced("([)]")', label: 'Closed in the wrong order' },
      ],
    },
    problems: [
      [20, 'Exactly this, with one more kind of bracket'],
      [1047, 'The top of the pile is the letter just before'],
      [155, 'A stack that always knows its smallest value'],
      [739, 'Keep the days that are still waiting for a warmer one'],
    ],
  },
  {
    id: 'queue',
    family: 'decisions',
    name: 'Queue: first in, first out',
    does: 'lets things wait in line and deals with the oldest first',
    what: 'Join at the back, leave from the front. Whatever has waited longest goes next.',
    spot: 'A list used with `push` and `shift`, or anything called a queue, a job or a buffer.',
    why: 'It keeps things fair and in order: jobs, messages, or the requests from the last minute.',
    cost: 'One step to join. Taking from the front of a long JavaScript list is slower, because the rest have to move up.',
    pitfall: 'Reading the front of an empty queue.',
    example: {
      code: `function recentCounts(times) {
  const recent = [];
  const counts = [];
  for (const time of times) {
    recent.push(time);
    while (recent[0] <= time - 60) {
      recent.shift();
    }
    counts.push(recent.length);
  }
  return counts;
}`,
      samples: [
        { call: 'recentCounts([0, 30, 65])', label: 'The first request is too old by the end' },
        { call: 'recentCounts([5, 10, 70, 71])', label: 'Two get dropped' },
      ],
    },
    problems: [
      [933, 'Exactly this: how many in the last few seconds?'],
      [1700, 'Whoever can’t be served goes to the back'],
      [232, 'Build a queue out of two stacks'],
    ],
  },

  /* ── Branching out ──────────────────────────────────────────────── */
  {
    id: 'recursion',
    family: 'branching',
    name: 'Recursion',
    does: 'solves a problem by calling itself on a smaller piece of it',
    what: 'The function calls itself with something smaller, until it’s small enough to answer directly.',
    spot: 'A function that uses its own name, and a check that stops it.',
    why: 'Some things contain smaller versions of themselves: lists in lists, folders in folders. Then the code can have the same shape.',
    cost: 'One call per piece. Every unfinished call takes up memory.',
    pitfall: 'No way to stop, or a step that doesn’t get smaller. It then calls itself until it crashes.',
    example: {
      code: `function flatten(list) {
  const flat = [];
  for (const item of list) {
    if (Array.isArray(item)) {
      flat.push(...flatten(item));
    } else {
      flat.push(item);
    }
  }
  return flat;
}`,
      samples: [
        { call: 'flatten([1, [2, 3], 4])', label: 'One list inside another' },
        { call: 'flatten([[1, [2]], 3])', label: 'Two levels deep' },
      ],
    },
    problems: [
      [509, 'Each answer needs the two before it'],
      [206, 'Turn the rest around first, then fix one link'],
      [2625, 'This one, with a limit on how deep to go'],
      [50, 'Halve the power instead of taking one off'],
    ],
  },
  {
    id: 'tree-walk',
    family: 'branching',
    name: 'Walking a tree',
    does: 'visits everything in a tree, branch by branch',
    what: 'Deal with one node, then do the same for each of its children.',
    spot: 'A function that loops over `children` or `replies`, or goes `left` and `right`, and calls itself.',
    why: 'Menus, comments, folders and web pages are all trees. A few lines reach every part, however deep it goes.',
    cost: 'One step per node. Memory grows with how deep the tree is.',
    pitfall: 'Forgetting that a node may have no children at all.',
    example: {
      code: `function countReplies(comment) {
  let total = 1;
  for (const reply of comment.replies ?? []) {
    total += countReplies(reply);
  }
  return total;
}`,
      samples: [
        { call: 'countReplies({ replies: [{}, { replies: [{}] }] })', label: 'Two replies, and a reply to one of them' },
        { call: 'countReplies({ replies: [{ replies: [{}, {}] }] })', label: 'One reply that got two of its own' },
      ],
    },
    problems: [
      [104, 'How deep is it? One more than its deepest child.'],
      [226, 'Swap the two sides of every node'],
      [112, 'Pass down how much is still to go'],
      [102, 'Go level by level, with a queue instead'],
    ],
  },
  {
    id: 'graph-search',
    family: 'branching',
    name: 'Exploring connections',
    does: 'follows connections outwards from a starting point',
    what: 'Start somewhere, and visit everything it leads to, then everything those lead to. Remember where you’ve been.',
    spot: 'A queue or a stack together with a set called `seen` or `visited`.',
    why: 'Links, friends and roads can lead back to where you started. The set keeps you from going in circles.',
    cost: 'Each place and each connection is looked at once.',
    pitfall: 'Marking a place as seen when you leave it instead of when you add it. It then ends up in the queue many times.',
    example: {
      code: `function clicksAway(links, start, goal) {
  const queue = [[start, 0]];
  const seen = new Set([start]);
  while (queue.length > 0) {
    const [page, clicks] = queue.shift();
    if (page === goal) return clicks;
    for (const next of links[page] ?? []) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push([next, clicks + 1]);
    }
  }
  return -1;
}`,
      samples: [
        {
          call: 'clicksAway({ home: ["blog", "shop"], blog: ["home"], shop: ["cart"] }, "home", "cart")',
          label: 'Two clicks from home',
        },
        { call: 'clicksAway({ home: ["blog"], blog: ["home"] }, "home", "cart")', label: 'There’s no way to get there' },
      ],
    },
    problems: [
      [733, 'Spread out from one square'],
      [1971, 'Can you get there at all?'],
      [200, 'Start again for every piece of land you haven’t seen'],
      [994, 'Spread from many places at once, minute by minute'],
    ],
  },
  {
    id: 'backtracking',
    family: 'branching',
    name: 'Try, undo, try again',
    does: 'tries every choice, and takes each one back before trying the next',
    what: 'Make a choice, carry on from there, then undo it and try the next one.',
    spot: 'A `push`, a call to itself, and a `pop`, in that order.',
    why: 'It finds every combination without building them all first, and it can give up early on a bad start.',
    cost: 'It grows very fast: 20 items have over a million subsets.',
    pitfall: 'Saving the list itself instead of a copy. Every saved result then changes along with it.',
    example: {
      code: `function pickTeams(people, size) {
  const teams = [];
  const team = [];
  function choose(from) {
    if (team.length === size) {
      teams.push([...team]);
      return;
    }
    for (let i = from; i < people.length; i++) {
      team.push(people[i]);
      choose(i + 1);
      team.pop();
    }
  }
  choose(0);
  return teams;
}`,
      samples: [
        { call: 'pickTeams(["Ana", "Bo", "Cy"], 2)', label: 'Every pair out of three' },
        { call: 'pickTeams(["Ana", "Bo"], 1)', label: 'Teams of one' },
      ],
    },
    problems: [
      [78, 'For each item: in or out?'],
      [46, 'The order matters now'],
      [39, 'You can pick the same one again'],
      [22, 'Only make choices that can still work out'],
    ],
  },
  {
    id: 'building-up',
    family: 'branching',
    name: 'Building on earlier answers',
    does: 'solves the small cases first and uses them for the bigger ones',
    what: 'Work out the answer for 1, then 2, then 3. Each one uses answers you already have. It’s also called dynamic programming.',
    spot: 'A list of answers filled from the start, where each entry looks back at earlier ones.',
    why: 'Going from the top down would solve the same small cases thousands of times.',
    cost: 'One entry per size, times the choices for each.',
    pitfall: 'A wrong first entry. Everything after it is built on it.',
    example: {
      code: `function fewestCoins(coins, amount) {
  const fewest = [0];
  for (let sum = 1; sum <= amount; sum++) {
    fewest[sum] = Infinity;
    for (const coin of coins) {
      if (coin <= sum) {
        fewest[sum] = Math.min(fewest[sum], fewest[sum - coin] + 1);
      }
    }
  }
  return fewest[amount];
}`,
      samples: [
        { call: 'fewestCoins([1, 3, 4], 6)', label: 'Taking the biggest coin first isn’t best' },
        { call: 'fewestCoins([2, 5], 3)', label: 'It can’t be done' },
      ],
    },
    problems: [
      [70, 'Each step needs only the last two answers'],
      [746, 'The same stairs, with a price on each'],
      [198, 'Take this one, or keep what you had?'],
      [322, 'Exactly this'],
    ],
  },
  {
    id: 'what-comes-first',
    family: 'branching',
    name: 'What has to come first',
    does: 'puts things in order so that nothing comes before what it needs',
    what: 'Before adding something, add everything it depends on. It’s also called a topological sort.',
    spot: 'A list of what each thing needs, and code that deals with those first.',
    why: 'Installing packages, building files and planning courses all need it.',
    cost: 'Each thing and each dependency is looked at once.',
    pitfall: 'Two things that need each other. No order works then, and the code has to notice.',
    example: {
      code: `function installOrder(needs) {
  const order = [];
  const done = new Set();
  function install(name) {
    if (done.has(name)) return;
    done.add(name);
    for (const other of needs[name] ?? []) {
      install(other);
    }
    order.push(name);
  }
  for (const name of Object.keys(needs)) {
    install(name);
  }
  return order;
}`,
      samples: [
        { call: 'installOrder({ app: ["ui", "db"], ui: ["css"], db: [] })', label: 'Everything the app needs comes first' },
        { call: 'installOrder({ css: [], ui: ["css"] })', label: 'It’s already in a good order' },
      ],
    },
    problems: [
      [207, 'Is there an order that works at all?'],
      [210, 'Now give the order'],
      [2115, 'A recipe can be an ingredient of another'],
    ],
  },

  /* ── Time and memory ────────────────────────────────────────────── */
  {
    id: 'async-steps',
    family: 'memory',
    name: 'Waiting for slow work',
    does: 'waits for slow work, such as a request, without stopping everything else',
    what: 'A promise stands for something that isn’t ready yet. `await` waits for it. `Promise.all` waits for several at the same time.',
    spot: '`async`, `await` and `Promise.all`.',
    why: 'Things that don’t need each other can wait together. Three requests of 100 ms then take 100 ms, not 300.',
    cost: 'One after another, the waits add up. Together, it’s only the longest one.',
    pitfall: 'A missing `await`. You then have the promise, not what’s in it.',
    example: {
      code: `const after = (ms, value) =>
  new Promise((done) => setTimeout(() => done(value), ms));

async function loadPage(id) {
  const user = await after(100, { id, name: "Ana" });
  const [posts, likes] = await Promise.all([
    after(200, ["hi", "bye"]),
    after(50, 3),
  ]);
  return user.name + ": " + posts.length + " posts, " + likes + " likes";
}`,
      samples: [
        { call: 'loadPage(7)', label: 'One wait, then two at the same time' },
        {
          call: `const begin = Date.now();
loadPage(7).then(() => Date.now() - begin);`,
          label: 'How many milliseconds it takes altogether',
          wrong: [
            { text: '350', note: 'That’s all three waits added up. The last two happen at the same time.' },
            { text: '200', note: 'That’s the longest wait, but it can’t start until the user is there.' },
            { text: '150', note: 'That leaves out the longest wait. `Promise.all` is only done when everything in it is.' },
          ],
        },
      ],
    },
    problems: [
      [2621, 'Make something that only waits'],
      [2723, 'Wait for two and use both'],
      [2721, 'Write Promise.all yourself'],
    ],
  },
  {
    id: 'retry',
    family: 'memory',
    name: 'Trying again',
    does: 'tries again when something fails, and gives up after a while',
    what: 'Try it. If it fails, wait a little and try again, longer each time. After a few tries, let the error through.',
    spot: 'A `try` and `catch` inside a loop, with a wait that grows.',
    why: 'Networks fail for a moment all the time. Waiting longer each time gives a busy server room to recover.',
    cost: 'Nothing when it works first time. Otherwise, the waits add up.',
    pitfall: 'Trying again when it can’t help, like after a wrong password, or doing something twice, like taking a payment.',
    example: {
      code: `const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function retry(task, tries) {
  for (let i = 1; i <= tries; i++) {
    try {
      return await task(i);
    } catch (error) {
      if (i === tries) throw error;
      await pause(100 * i);
    }
  }
}`,
      samples: [
        {
          call: `retry(async (n) => {
  if (n < 3) throw new Error("busy");
  return "worked on try " + n;
}, 5);`,
          label: 'It works on the third try',
        },
        {
          call: `retry(async (n) => {
  throw new Error("no luck on try " + n);
}, 2);`,
          label: 'It never works',
        },
      ],
    },
    problems: [
      [2715, 'Start something, but let it be called off'],
      [2637, 'Give up if it takes too long'],
      [2725, 'Do something again and again until told to stop'],
    ],
  },
  {
    id: 'debounce',
    family: 'memory',
    name: 'Waiting for a pause',
    does: 'waits until things have been quiet for a moment before it acts',
    what: 'Each call cancels the one before and starts the wait again. Only the last one gets through. It’s called debouncing.',
    spot: '`clearTimeout` followed by `setTimeout`, both on the same timer.',
    why: 'A search box shouldn’t send a request for every letter. It should wait until you stop typing.',
    cost: 'One timer, however many calls there are.',
    pitfall: 'Making a new debounced function on every render in React. Each has a timer of its own, so nothing gets canceled.',
    example: {
      code: `function debounce(action, ms) {
  let timer;
  return (value) => {
    clearTimeout(timer);
    timer = setTimeout(() => action(value), ms);
  };
}`,
      samples: [
        {
          call: `const sent = [];
const search = debounce((text) => sent.push(text), 100);
search("c");
search("ca");
search("cat");
new Promise((done) => setTimeout(() => done(sent), 500));`,
          label: 'Three quick calls, one search',
        },
      ],
    },
    problems: [
      [2627, 'Exactly this'],
      [2715, 'The part that cancels a timer'],
      [2666, 'Let only the first call through instead'],
    ],
  },
  {
    id: 'memoization',
    family: 'memory',
    name: 'Remembering answers',
    does: 'keeps answers it has worked out, so it doesn’t have to do it twice',
    what: 'Before doing the work, look for a saved answer. If there isn’t one, do the work and save it.',
    spot: 'A cache that’s checked first and filled at the end, or `useMemo`, `lru_cache` and the like.',
    why: 'Some work is slow or costs money, and the same question comes up again and again.',
    cost: 'The first time costs the same as before. After that it’s one lookup, and the memory to keep it.',
    pitfall: 'Keeping answers that go out of date. Every cache needs a rule for when to forget.',
    example: {
      code: `function memoize(work) {
  const cache = new Map();
  return (input) => {
    if (cache.has(input)) {
      return cache.get(input);
    }
    const result = work(input);
    cache.set(input, result);
    return result;
  };
}`,
      samples: [
        {
          call: `let runs = 0;
const square = memoize((n) => {
  runs++;
  return n * n;
});
square(4);
square(4);
square(5);
runs;`,
          label: 'Three questions. How often did it do the work?',
        },
        {
          call: `const square = memoize((n) => n * n);
square(6);
square(6);`,
          label: 'The second answer comes from the cache',
        },
      ],
    },
    problems: [
      [2623, 'Exactly this, for more than one input'],
      [2622, 'Answers that expire'],
      [146, 'Forget what hasn’t been used for longest'],
    ],
  },
  {
    id: 'events',
    family: 'memory',
    name: 'Telling whoever is listening',
    does: 'lets other code sign up to hear when something happens',
    what: 'Keep a list of functions for each kind of event. When it happens, call every one of them.',
    spot: '`on`, `emit`, `subscribe` or `addEventListener`.',
    why: 'The code that makes something happen doesn’t need to know who cares about it.',
    cost: 'One call per listener each time.',
    pitfall: 'Never signing off. Old listeners pile up, keep memory in use and run twice.',
    example: {
      code: `function createEmitter() {
  const listeners = {};
  return {
    on(name, listener) {
      listeners[name] ??= [];
      listeners[name].push(listener);
      return () => {
        listeners[name] = listeners[name].filter((l) => l !== listener);
      };
    },
    emit(name, value) {
      for (const listener of listeners[name] ?? []) {
        listener(value);
      }
    },
  };
}`,
      samples: [
        {
          call: `const got = [];
const events = createEmitter();
const stop = events.on("sale", (item) => got.push(item));
events.emit("sale", "mug");
stop();
events.emit("sale", "pen");
got;`,
          label: 'Listen, then stop listening',
        },
        {
          call: `const got = [];
const events = createEmitter();
events.on("sale", (price) => got.push(price));
events.on("sale", (price) => got.push(price * 2));
events.emit("sale", 3);
got;`,
          label: 'Two listeners for one event',
        },
      ],
    },
    problems: [
      [2694, 'Exactly this'],
      [2665, 'One object, three functions, one shared number'],
      [2622, 'Things that sign themselves off after a while'],
    ],
  },
  {
    id: 'closures',
    family: 'memory',
    name: 'Functions that remember',
    does: 'makes a function that keeps something to itself',
    what: 'A function can use variables from the place it was made, even after that place is done. Each one gets variables of its own.',
    spot: 'A function that returns a function, or a small function inside another that uses its variables.',
    why: 'It keeps a value private and lets it last between calls, without a global variable or a class.',
    cost: 'Whatever it remembers stays in memory for as long as the function does.',
    pitfall: 'An old value. In React, a handler made in an earlier render still sees the state from back then.',
    example: {
      code: `function createCounter(start) {
  let count = start;
  return () => {
    count++;
    return count;
  };
}`,
      samples: [
        {
          call: `const next = createCounter(10);
next();
next();
next();`,
          label: 'It carries on where it left off',
        },
        {
          call: `const a = createCounter(0);
const b = createCounter(5);
a();
b();
a();`,
          label: 'Two counters don’t share a count',
        },
      ],
    },
    problems: [
      [2620, 'Exactly this, but give the number before adding'],
      [2666, 'Remember whether it has been called'],
      [2629, 'A function made out of other functions'],
    ],
  },
  {
    id: 'object-with-state',
    family: 'memory',
    name: 'Objects that keep track',
    does: 'keeps data and the ways to change it together in one object',
    what: 'The object holds the data. Its methods are the only way in, so they can keep the data in order.',
    spot: 'A class with fields, and methods that use `this` or `self`.',
    why: 'The rules live in one place. No one can add half an item to the cart.',
    cost: 'It depends on what it holds. A good choice inside makes every method quick.',
    pitfall: 'Handing out the inner list itself. Other code can then change it and skip the rules.',
    example: {
      code: `class Cart {
  items = new Map();

  add(name, price) {
    const item = this.items.get(name) ?? { price, count: 0 };
    item.count++;
    this.items.set(name, item);
  }

  total() {
    let sum = 0;
    for (const { price, count } of this.items.values()) {
      sum += price * count;
    }
    return sum;
  }
}`,
      samples: [
        {
          call: `const cart = new Cart();
cart.add("pen", 2);
cart.add("mug", 9);
cart.add("pen", 2);
cart.total();`,
          label: 'The same thing twice',
        },
        {
          call: `const cart = new Cart();
cart.add("bag", 30);
cart.total();`,
          label: 'One item',
        },
      ],
    },
    problems: [
      [1603, 'Keep three counts and check before you change them'],
      [2043, 'Every move has to be checked first'],
      [1396, 'Remember who is still on the way'],
      [706, 'Build the lookup table itself'],
    ],
  },
  /* ── What breaks in real apps ───────────────────────────────────── */
  {
    id: 'batch-loading',
    family: 'apps',
    name: 'Asking once for everything',
    does: 'goes to the database once for a whole list, instead of once for each item',
    what: 'Collect the ids of everything you need first. Then ask for all of them together, and hand out what comes back.',
    spot: 'A query with a list in it, such as `in: ids` or `WHERE id IN (…)`. Its opposite is just as easy to spot: a query or a `fetch` inside a loop.',
    why: 'Every trip to the database takes a few milliseconds. For a page of 100 posts, one trip per author means 101 trips. This way it’s two.',
    cost: 'Two trips, no matter how long the list is, and the memory for what comes back.',
    pitfall: 'Putting the query inside the loop, because “for each post, get its author” is how you’d say it. With ten rows on your own computer, nobody notices.',
    example: {
      code: `// Stands in for a real database
const table = [{ id: 1, name: "Ana" }, { id: 2, name: "Bo" }, { id: 3, name: "Cleo" }];
let trips = 0;
function findUsers({ where }) {
  trips++;
  return table.filter((user) => where.id.in.includes(user.id));
}

function authorsOf(posts) {
  const ids = [...new Set(posts.map((post) => post.by))];
  const users = findUsers({ where: { id: { in: ids } } });
  const names = new Map(users.map((user) => [user.id, user.name]));
  return posts.map((post) => names.get(post.by));
}`,
      mistake: {
        line: 'return posts.map((post) => names.get(post.by));',
        instead: 'return users.map((user) => user.name);',
        meaning: 'A database gives each person once, and in its own order. So now it says that Ana wrote what Bo wrote.',
      },
      samples: [
        { call: 'authorsOf([{ by: 2 }, { by: 1 }, { by: 2 }])', label: 'Three posts by two people' },
        {
          call: `authorsOf([{ by: 2 }, { by: 1 }, { by: 2 }, { by: 3 }]);
trips;`,
          label: 'Four posts. How often does it go to the database?',
          wrong: [
            { text: '4', note: 'That’s one trip for each post, which is what a query inside a loop would do.' },
            { text: '3', note: 'That’s one trip for each person. It asks for all of them at once.' },
            { text: '2', note: 'The posts were there already, so the only trip is for the authors.' },
          ],
        },
      ],
    },
    problems: [
      [1378, 'One query that brings the matching rows along'],
      [175, 'The same, when some of them have no match'],
      [2722, 'What comes after the query: put two lists together by id'],
    ],
    tryIt: 'Most database libraries can print every query they send. Turn that on and open a page with a list. If the same query shows up once for each row, it’s asking inside a loop.',
  },
  {
    id: 'error-handling',
    family: 'apps',
    name: 'When it goes wrong',
    does: 'expects that something can fail, and decides what happens then',
    what: 'Ask what can fail. Then decide what should happen: tell the person, use something else, or stop. What counts is that it doesn’t fail in silence.',
    spot: 'A `catch` that does something useful with the error, and a check of `response.ok` after a `fetch`.',
    why: 'Connections drop, files go missing and servers get busy. Without this, people see an empty page, or “Saved” when nothing was.',
    cost: 'Next to nothing while things go well. The work is in deciding what people should see when they don’t.',
    pitfall: 'An empty `catch`: the error is gone, and with it every hint at what happened. And `fetch` has a trap of its own, because it doesn’t fail when the server answers with an error.',
    example: {
      code: `async function save(draft, send) {
  try {
    const response = await send(draft);
    if (!response.ok) throw new Error("the server said " + response.status);
    return "Saved";
  } catch (error) {
    return "Not saved: " + error.message;
  }
}`,
      mistake: {
        line: 'if (!response.ok) throw new Error("the server said " + response.status);',
        meaning: 'Somebody thinks that their text is safe, and it’s gone.',
      },
      samples: [
        { call: 'save("Hi", async () => ({ ok: true, status: 200 }))', label: 'It works' },
        {
          call: `save("Hi", async () => {
  throw new Error("no connection");
});`,
          label: 'There’s no answer at all',
          wrong: [
            { text: 'An error: no connection', note: 'That’s what `send` throws, but the `catch` keeps it from going any further.' },
            { text: '"Saved"', note: 'The error skips the rest of the `try`, so line 5 never runs.' },
            { text: '"Not saved: the server said undefined"', note: 'Without an answer, the code never gets to line 4.' },
          ],
        },
        { call: 'save("Hi", async () => ({ ok: false, status: 500 }))', label: 'There’s an answer, but it isn’t good news' },
      ],
    },
    problems: [
      [2704, 'Say what went wrong in the error itself'],
      [2726, 'Some input has to fail, and not give a wrong answer'],
      [2637, 'Turn waiting forever into an error'],
    ],
    tryIt: 'Fill in a form, turn off your Wi-Fi, and save it. Does the app say that it didn’t work? And is what you typed still there?',
  },
  {
    id: 'race-condition',
    family: 'apps',
    name: 'Who gets there first',
    does: 'keeps things that happen at the same time from getting in each other’s way',
    what: 'When two things run at once, either one can finish first. So check that an answer is still wanted before you use it, or let only one in at a time.',
    spot: 'A number or a flag that is checked after an `await`, an `AbortController`, a lock, or `FOR UPDATE` in a query.',
    why: 'You type “ca”, then “cat”. If the answer for “ca” takes longer, it comes in last, and the page shows the wrong results.',
    cost: 'One more check. A lock costs more, because everybody else has to wait for it.',
    pitfall: 'Trusting that it works on your own computer. There, answers come back fast and in order, and nobody else is using the app.',
    example: {
      code: `// Stands in for a server. The shorter the word, the longer it takes.
const search = (text) =>
  new Promise((done) => setTimeout(() => done("Results for " + text), 600 / text.length));

let latest = 0;
let shown = "Nothing yet";

async function onType(text) {
  const turn = ++latest;
  const results = await search(text);
  if (turn !== latest) return;
  shown = results;
}`,
      mistake: {
        line: 'if (turn !== latest) return;',
        meaning: 'The search box says “cat”, and the results are for “ca”.',
      },
      samples: [
        {
          call: `Promise.all([onType("ca"), onType("cat")])
  .then(() => shown);`,
          label: 'The answer for “ca” comes in last',
          wrong: [
            { text: '"Results for ca"', note: 'That answer does come in last, but a newer search has begun by then.' },
            { text: '"Nothing yet"', note: 'Only the older answer is thrown away. The newest one is shown.' },
            { text: 'undefined', note: 'That’s what `onType` gives back. The last line asks for `shown`.' },
          ],
        },
        {
          call: `Promise.all([onType("cat"), onType("ca")])
  .then(() => shown);`,
          label: 'The other way round: a letter is deleted',
        },
      ],
    },
    problems: [
      [1114, 'Three things that start at once, and have to happen in order'],
      [1115, 'Two loops that have to take turns'],
    ],
    tryIt: 'Open the developer tools of your browser and set the network to slow. Search for something, and change the search before the results are in. Which results stay?',
  },
  {
    id: 'owner-check',
    family: 'apps',
    name: 'Is this yours?',
    does: 'checks that something belongs to whoever asks for it',
    what: 'The id in a link says which note is meant, and not who may read it. So compare its owner with the person who is signed in, every time.',
    spot: 'Something like `if (note.userId !== user.id)` right after a lookup, or a query that asks for the id and the owner together.',
    why: 'Change `/notes/41` to `/notes/42` in the address, and without this check you’re reading somebody else’s note.',
    cost: 'One comparison. If the owner is part of the query, not even that.',
    pitfall: 'Only checking that somebody is signed in, or only hiding the button. Anyone can send the request without your page.',
    example: {
      code: `const notes = {
  41: { owner: "ana", text: "Buy milk" },
  42: { owner: "bo", text: "Plan a surprise for Ana" },
};

function readNote(id, user) {
  const note = notes[id];
  if (!note) return "Not found";
  if (note.owner !== user) return "Not found";
  return note.text;
}`,
      mistake: {
        line: 'if (note.owner !== user) return "Not found";',
        meaning: 'So much for the surprise. Anyone could read every note, just by trying other numbers.',
      },
      samples: [
        { call: 'readNote(41, "ana")', label: 'A note of their own' },
        {
          call: 'readNote(42, "ana")',
          label: 'A note that belongs to somebody else',
          wrong: [
            { text: '"Plan a surprise for Ana"', note: 'That’s what the note says, but it’s Bo’s.' },
            { text: '"Buy milk"', note: 'That’s in note 41.' },
            { text: '"bo"', note: 'It compares the owner. It doesn’t tell who it is.' },
          ],
        },
        { call: 'readNote(43, "ana")', label: 'A note that doesn’t exist gets the same answer' },
      ],
    },
    // Nothing on LeetCode has users who may see some things and not others
    problems: [],
    tryIt: 'Make two accounts. Sign in with the second one, and open a link to something that belongs to the first one. It should look just like a link to something that doesn’t exist.',
  },
  {
    id: 'missing-values',
    family: 'apps',
    name: 'What if it’s missing?',
    does: 'has an answer ready for when something isn’t there',
    what: 'Before you use something, ask what happens if it isn’t there, or if the list is empty. Then choose: a value that stands in for it, a message, or leaving early.',
    spot: '`?.` and `??`, and checks such as `if (!user)` or `if (list.length === 0)`.',
    why: 'New users have no picture, no orders and sometimes no name. Code that was only tried with complete data breaks for them first.',
    cost: 'A check for each thing that can be missing.',
    pitfall: 'A stand-in that hides the problem. With `price ?? 0`, something without a price is sold for nothing.',
    example: {
      code: `function greet(user) {
  const name = user?.name ?? "there";
  const lastVisit = user?.visits?.at(-1);
  if (!lastVisit) return "Hi " + name + "!";
  return "Hi " + name + ", you were last here on " + lastVisit;
}`,
      mistake: {
        line: 'if (!lastVisit) return "Hi " + name + "!";',
        meaning: 'That’s how the app would greet everyone who’s new.',
      },
      samples: [
        { call: 'greet({ name: "Ana", visits: ["Monday", "Friday"] })', label: 'Everything is there' },
        {
          call: 'greet(undefined)',
          label: 'Nobody is signed in',
          wrong: [
            { text: 'An error: cannot read property \'name\' of undefined', note: 'That’s what `user.name` would do. With `user?.name`, it’s just missing.' },
            { text: '"Hi undefined!"', note: 'It would say that without `?? "there"`.' },
          ],
        },
        { call: 'greet({ name: "Bo", visits: [] })', label: 'Somebody new, with an empty list' },
      ],
    },
    problems: [
      [2619, 'Decide what an empty list should give'],
      [2727, 'Tell what is empty from what isn’t'],
      [2705, 'Take out everything that’s missing, however deep it is'],
    ],
    tryIt: 'Make a new account and open every page before you fill anything in. Wherever it says `undefined`, `NaN` or “Invalid Date”, there’s a check to add.',
  },
  {
    id: 'transaction',
    family: 'apps',
    name: 'All or nothing',
    does: 'makes several changes that either all happen or not at all',
    what: 'Put the changes that belong together in one transaction. If one of them fails, the others are undone, as if nothing had happened.',
    spot: '`$transaction`, `BEGIN` and `COMMIT`, or `@Transactional`, around two or more changes.',
    why: 'Sending money takes two changes: less in one account, more in another. If the second one fails, the money is gone.',
    cost: 'Others may have to wait until it’s done. So keep slow things, like sending an email, out of it.',
    pitfall: 'Two changes in a row without one. It works in every test, until something fails right between them. Or using `db` inside instead of `tx`, because then that change isn’t part of it.',
    example: {
      code: `let accounts = { ana: 50, bo: 20 };

// Stands in for a real database: nothing counts before the last line
function transaction(work) {
  const tx = { ...accounts };
  work(tx);
  accounts = tx;
}

function send(sender, receiver, amount) {
  transaction((tx) => {
    tx[sender] -= amount;
    if (!(receiver in tx)) throw new Error("No such account");
    tx[receiver] += amount;
  });
  return accounts;
}`,
      mistake: {
        line: 'tx[sender] -= amount;',
        instead: 'accounts[sender] -= amount;',
        meaning: 'That change goes around the transaction, so it isn’t undone. Ana has paid, and nobody got the money.',
      },
      samples: [
        { call: 'send("ana", "bo", 10)', label: 'Both changes work' },
        {
          call: `try {
  send("ana", "cleo", 10);
} catch {
  // “No such account”
}
accounts;`,
          label: 'The second change can’t work',
        },
      ],
    },
    problems: [
      [2043, 'A transfer that can’t go through changes nothing'],
      [2241, 'Work out the whole withdrawal before you take anything'],
    ],
    tryIt: 'On your own computer, put `throw new Error("stop")` between two changes that belong together, and run it. Then look in the database. Is the first change still there?',
  },
  {
    id: 'idempotency',
    family: 'apps',
    name: 'Not twice',
    does: 'makes sure that asking twice doesn’t do it twice',
    what: 'Give every request an id. Before doing the work, check whether that id has been dealt with already. If it has, give the same answer again.',
    spot: 'An idempotency key, an event id that is looked up first, `ON CONFLICT DO NOTHING`, or `if (isSending) return;`.',
    why: 'People click twice. Apps try again when the connection drops. And services like Stripe send a message again if they aren’t sure that you got it.',
    cost: 'One lookup per request, and a place to keep the ids.',
    pitfall: 'Only turning off the button. The same request can still come in twice, for example when the app tries again.',
    example: {
      code: `const orders = new Map();
let charged = 0;

function checkout(requestId, amount) {
  if (orders.has(requestId)) return orders.get(requestId);
  charged += amount;
  const order = { number: orders.size + 1, amount };
  orders.set(requestId, order);
  return order;
}`,
      mistake: {
        line: 'if (orders.has(requestId)) return orders.get(requestId);',
        meaning: 'Somebody ordered once and paid twice.',
      },
      samples: [
        {
          call: `checkout("r1", 30);
checkout("r1", 30);
charged;`,
          label: 'A double click sends the same request twice',
          wrong: [
            { text: '60', note: 'That’s what a double click costs when nobody looks at the id.' },
            { text: '0', note: 'The first request does take the money. Only the second one doesn’t.' },
            { text: '{ number: 1, amount: 30 }', note: 'That’s what both calls return. The last line asks for something else.' },
          ],
        },
        {
          call: `checkout("r1", 30);
checkout("r2", 30);`,
          label: 'Two orders that happen to cost the same',
        },
      ],
    },
    problems: [
      [2666, 'Only the first call does anything'],
      [2623, 'The same question again gets the answer from before'],
    ],
    tryIt: 'Press a button that saves or sends something twice, as fast as you can. Then count how many there are.',
  },
  {
    id: 'pagination',
    family: 'apps',
    name: 'A page at a time',
    does: 'hands out a long list one page at a time',
    what: 'Ask for a fixed number of items, starting where the page before ended. Asking for one more than you show tells you whether there’s a next page.',
    spot: '`skip` and `take`, `LIMIT` and `OFFSET`, `(page - 1) * size`, or a cursor that says where the next page starts.',
    why: 'A list of 20 rows can have 200,000 a year later. Loading all of them to show the first 20 makes the page slow, and one day it won’t load at all.',
    cost: 'Only the rows of one page. But to skip rows, the database still has to go past them, so page 5,000 is slow. With a cursor it isn’t.',
    pitfall: 'Leaving out the order. Without an `ORDER BY`, the same row can turn up on two pages, and another one on none.',
    example: {
      code: `// Stands in for a real database
const db = {
  messages: ["hi", "hello", "lunch?", "sure", "at noon?", "ok"],
  find({ skip, take }) {
    return db.messages.slice(skip, skip + take);
  },
};

function getPage(page, size) {
  const rows = db.find({ skip: (page - 1) * size, take: size + 1 });
  const hasMore = rows.length > size;
  return { items: rows.slice(0, size), hasMore };
}`,
      mistake: {
        line: 'const rows = db.find({ skip: (page - 1) * size, take: size + 1 });',
        instead: 'const rows = db.find({ skip: (page - 1) * size, take: size });',
        meaning: 'So nobody would ever see a button for the next page.',
      },
      samples: [
        { call: 'getPage(1, 4)', label: 'The first page' },
        { call: 'getPage(2, 4)', label: 'The last page isn’t full' },
        {
          call: 'getPage(2, 3)',
          label: 'The last page is just full',
          wrong: [
            { text: '{ items: ["sure", "at noon?", "ok"], hasMore: true }', note: 'The page is full, but it asked for a 4th row, and there wasn’t one.' },
            { text: '{ items: ["lunch?", "sure", "at noon?"], hasMore: true }', note: 'Page 1 has the first three, so page 2 starts with the 4th.' },
          ],
        },
      ],
    },
    problems: [
      [2677, 'Cut a list into pages'],
      [176, 'Skip one row and take one'],
      [177, 'Skip as many rows as you’re told, then take one'],
    ],
    tryIt: 'On your own computer, fill a table with 10,000 made-up rows and open the page that lists them. If it gets slow, it’s loading all of them.',
  },
] as const satisfies readonly PatternShape[];

export type PatternId = (typeof patterns)[number]['id'];

export interface Pattern extends PatternShape {
  id: PatternId;
}

export const PATTERNS: readonly Pattern[] = patterns;

const byId = new Map<string, Pattern>(PATTERNS.map((p) => [p.id, p]));

export function isPatternId(id: string): id is PatternId {
  return byId.has(id);
}

export function patternById(id: PatternId): Pattern {
  return byId.get(id)!;
}

export function familyOf(pattern: Pattern): Family {
  return FAMILIES.find((f) => f.id === pattern.family)!;
}
