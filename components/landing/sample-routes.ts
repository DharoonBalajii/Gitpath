import type { LineColor } from '@/lib/line/colors';
import type { Lane } from '@/lib/line/route-layout';

/**
 * Example course outlines for the landing page. The files are real paths in
 * each project; the lesson titles describe what those files do.
 */

export interface SampleLesson {
  title: string;
  file: string;
}

export interface SampleModule {
  /** Shown beside the branch. The opening module sits on the trunk and has none. */
  name?: string;
  line: LineColor;
  lane: Lane;
  lessons: SampleLesson[];
}

export interface SampleRoute {
  id: string;
  repo: string;
  modules: SampleModule[];
}

export const sampleRoutes: readonly [SampleRoute, ...SampleRoute[]] = [
  {
    id: 'express',
    repo: 'expressjs/express',
    modules: [
      {
        line: 'yellow',
        lane: 0,
        lessons: [
          { title: 'The front door', file: 'index.js' },
          { title: 'How an app is made', file: 'lib/express.js' },
        ],
      },
      {
        name: 'The app object',
        line: 'tomato',
        lane: -1,
        lessons: [
          { title: 'Settings and defaults', file: 'lib/application.js' },
          { title: 'What app.use really does', file: 'lib/application.js' },
        ],
      },
      {
        name: 'Requests and replies',
        line: 'sky',
        lane: 1,
        lessons: [
          { title: 'Reading a request', file: 'lib/request.js' },
          { title: 'Sending a response', file: 'lib/response.js' },
          { title: 'Cookies and headers', file: 'lib/response.js' },
        ],
      },
      {
        name: 'Views',
        line: 'green',
        lane: -1,
        lessons: [
          { title: 'Finding a template', file: 'lib/view.js' },
          { title: 'ETags and content types', file: 'lib/utils.js' },
        ],
      },
    ],
  },
  {
    id: 'flask',
    repo: 'pallets/flask',
    modules: [
      {
        line: 'yellow',
        lane: 0,
        lessons: [
          { title: 'What Flask() sets up', file: 'src/flask/app.py' },
          { title: 'Loading config', file: 'src/flask/config.py' },
        ],
      },
      {
        name: 'Contexts',
        line: 'sky',
        lane: 1,
        lessons: [
          { title: 'App and request context', file: 'src/flask/ctx.py' },
          { title: 'Where g comes from', file: 'src/flask/globals.py' },
        ],
      },
      {
        name: 'Routing at scale',
        line: 'orchid',
        lane: -1,
        lessons: [
          { title: 'Class-based views', file: 'src/flask/views.py' },
          { title: 'Splitting into blueprints', file: 'src/flask/blueprints.py' },
          { title: 'Signed sessions', file: 'src/flask/sessions.py' },
        ],
      },
      {
        name: 'Tools',
        line: 'tomato',
        lane: 1,
        lessons: [
          { title: 'The flask command', file: 'src/flask/cli.py' },
          { title: 'The test client', file: 'src/flask/testing.py' },
        ],
      },
    ],
  },
  {
    id: 'zustand',
    repo: 'pmndrs/zustand',
    modules: [
      {
        line: 'yellow',
        lane: 0,
        lessons: [
          { title: 'A store without React', file: 'src/vanilla.ts' },
          { title: 'The create hook', file: 'src/react.ts' },
        ],
      },
      {
        name: 'Middleware',
        line: 'green',
        lane: -1,
        lessons: [
          { title: 'Saving state', file: 'src/middleware/persist.ts' },
          { title: 'Redux DevTools', file: 'src/middleware/devtools.ts' },
          { title: 'Immer updates', file: 'src/middleware/immer.ts' },
        ],
      },
      {
        name: 'Fewer re-renders',
        line: 'tomato',
        lane: 1,
        lessons: [
          { title: 'Shallow comparison', file: 'src/vanilla/shallow.ts' },
          { title: 'Custom equality', file: 'src/traditional.ts' },
        ],
      },
      {
        name: 'Types',
        line: 'sky',
        lane: -1,
        lessons: [
          { title: 'Merging store types', file: 'src/middleware/combine.ts' },
          { title: 'Selector subscriptions', file: 'src/middleware/subscribeWithSelector.ts' },
        ],
      },
    ],
  },
];
