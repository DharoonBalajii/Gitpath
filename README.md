# Gitpath

**Understand the code you didn’t write.**

AI writes a working function in seconds. Gitpath makes sure you can also explain it. Paste some code or
import a GitHub project, follow the logic step by step, answer questions about it, and practice the same
idea on LeetCode.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/lesson-dark.png">
  <img src="docs/images/lesson-light.png" width="720" alt="A lesson in Gitpath: a function with the current line lit up, a button to go one step further, and the value of every variable at that moment">
</picture>

## What it does

- **Finds the logic.** It reads JavaScript, TypeScript, Python, Java and Go, and recognizes 45 ideas that
  most code is built from, such as lookup tables, sliding windows, retries and memoization.
- **Shows what breaks in real apps.** Eight of these ideas are about what goes wrong once other people use
  an app: a double click that pays twice, or a link that opens somebody else’s note. Take out the line that
  prevents it, and see what happens.
- **Runs it.** You go through the code line by line and see every variable change.
- **Breaks it.** One line gets a small mistake. You see what the code returns and what it should return,
  and find the line. That’s the skill you need most when AI writes your code.
- **Asks you about it.** What does this call return? What is `left` after line 4? What changes if `<`
  becomes `<=`? These answers come from running the code, not from what a model thinks it does.
- **Suggests LeetCode problems.** 142 problems are matched to the ideas. Get a question about sliding
  windows wrong, and that’s what you practice next.
- **Remembers what you know.** Every idea has a level on your skill map, and questions come back after 1, 3,
  7, 21 and 60 days.
- **Explains the whole project.** Lessons about how files work together, and a tutor that knows the lesson
  you have open.

You can try it without an account at `/demo/lesson`.

## How it works

```mermaid
flowchart LR
  A["GitHub project<br/>or pasted code"] --> B["Read into<br/>syntax trees"]
  B --> C["Ideas recognized<br/>by rules"]
  C --> D["Course planned"]
  D -- "someone opens a lesson" --> E["Claude Haiku<br/>writes it, once"]
  E --> F["Example runs<br/>in a sandbox"]
  F --> G["Step player<br/>and quizzes"]
  G --> H["Skill map, reviews,<br/>LeetCode problems"]
```

The rule behind the design: **a model only does what nothing else can.** Everything that can be computed is
computed, because that’s free, and because it’s right.

| Part | How it’s done | AI |
|---|---|---|
| Finding functions worth a lesson | tree-sitter turns each file into a syntax tree, and rules recognize the ideas ([lib/logic/code](lib/logic/code)) | No |
| Running the code | QuickJS in WebAssembly, without access to the network or files, with limits on time and memory ([lib/logic/run](lib/logic/run)) | No |
| Questions about what code does | Made from the recorded run. For “what if”, one line is changed or taken out and the code runs again ([lib/logic/questions.ts](lib/logic/questions.ts)) | No |
| LeetCode problems, levels, reviews | A library of ideas and spaced repetition ([lib/logic/patterns](lib/logic/patterns), [lib/learning](lib/learning)) | No |
| Bugs to find | One line gets a believable mistake, and the code runs again. Other lines where a small change would help just as well are left out, so only one answer is right ([lib/logic/find-bug.ts](lib/logic/find-bug.ts)) | No |
| Explaining the code, and asking why it’s done this way | One request per lesson, when it’s opened for the first time ([lib/lessons](lib/lessons)) | Yes |
| Tutor, and feedback on your own explanation | One request per message | Yes |

A model that writes quizzes sometimes gets the answer wrong. So every question that Claude writes is given
back to it without the answer, and it’s only used if Claude picks the same option again.

## What it costs

A lesson is written when someone opens it for the first time, and everyone after that reads the same one.
With Claude Haiku 5.5, that comes to about:

| | Estimated cost |
|---|---|
| Import a project and plan its course | $0.002 |
| A lesson about one function | $0.002 |
| A lesson about how files work together | $0.003 |
| A whole project, if every lesson gets opened | $0.04 |
| Opening a lesson again, quizzes, reviews, LeetCode suggestions | nothing |

These are calculated from the prices and from how long requests usually are. `pnpm ai:check` measures it
with your own key, for less than a cent.

Three limits keep a mistake or a busy day from getting expensive: $5 a month, $0.50 a day, and $0.10 a day for
each person. The most that a request could cost is set aside in the database before it’s sent, so many
requests at once can’t go over a limit together. When a limit is reached, the app goes on without AI. The
admin page shows what was spent and on what.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer and [pnpm](https://pnpm.io).

```bash
git clone https://github.com/DharoonBalajii/Gitpath.git
cd Gitpath
pnpm install
cp .env.example .env
```

Put a secret into `AUTH_SECRET` in `.env`. You can make one with `openssl rand -base64 32`.

Start the database, and leave it running. It comes with the project, so there’s nothing to install:

```bash
pnpm db:local
```

If something else uses port 5432, run `DEV_DB_PORT=5433 pnpm db:local` instead, and change the port in
`DATABASE_URL` and `DIRECT_URL` in `.env` too.

In a second terminal, create the tables and start the app:

```bash
pnpm db:push
pnpm db:seed
pnpm dev
```

Then open http://localhost:3000/api/dev-login. That signs you in as a test user, and only works on your own
computer.

### Connect Claude

Without AI you still get the step player, the quizzes from running code, and the LeetCode suggestions. For
written explanations and the tutor, connect Claude:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

With `ant auth login`, also set `AI_PROVIDER="claude"` in `.env`. With a key in `ANTHROPIC_API_KEY`, that’s
not needed. Restart the app, and run `pnpm ai:check` to see if it works.

Gemini, OpenRouter, DeepSeek and models of your own work too, see [.env.example](.env.example). The spending
limits only count what Claude costs.

### Sign in with GitHub

Create an OAuth app at https://github.com/settings/developers with the callback URL
`http://localhost:3000/api/auth/callback/github`, and put its ID and secret into `GITHUB_CLIENT_ID` and
`GITHUB_CLIENT_SECRET`.

## Put it online

All it needs is a server with [Docker](https://docs.docker.com/engine/install/). The database, the queue and
the app run on it together. On the server:

```bash
git clone https://github.com/DharoonBalajii/Gitpath.git
cd Gitpath
cp .env.example .env
```

Fill in the [settings](#settings-for-a-server) in `.env`, then build and start everything:

```bash
docker compose build
docker compose up -d postgres redis
docker compose run --rm worker pnpm db:push
docker compose run --rm worker pnpm db:seed
docker compose up -d
```

The app is now at port 3000. For your own domain with HTTPS, put a web server such as
[Caddy](https://caddyserver.com) in front of it, which gets the certificate by itself:

```bash
caddy reverse-proxy --from gitpath.example.com --to localhost:3000
```

Imports run in a worker of their own. Start more workers if there are many imports:
`docker compose up -d --scale worker=3`. They share nothing but the database and the queue.

### Settings for a server

- [ ] `AUTH_SECRET`, new and random
- [ ] `NEXTAUTH_URL`, the address of the site, such as `https://gitpath.example.com`
- [ ] `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` of an OAuth app with your address in its callback URL
- [ ] `ANTHROPIC_API_KEY`, and the `AI_…_BUDGET_USD` limits if the usual ones don’t suit you
- [ ] `ADMIN_PASSWORD` and `ADMIN_JWT_SECRET`, both new and random. Who may sign in at `/admin` is listed in
      [lib/admin/auth.ts](lib/admin/auth.ts).
- [ ] `CRON_SECRET`, and the daily job below

`docker-compose.yml` sets the addresses of the database and the queue itself.

### Updates

On the server, `git pull`, build the images again, run `db:push`, and start everything like above.

Or let GitHub do it: on a push to `main`, [ci.yml](.github/workflows/ci.yml) tests the project and builds the
images. With the secrets `LIGHTSAIL_HOST`, `LIGHTSAIL_USER` and `LIGHTSAIL_SSH_KEY` it also updates an AWS
Lightsail server, where the project has to be in `/opt/github2course`.

### Daily account deletion

People who choose "Delete in 30 days" on their profile are deleted by a daily job. Nothing
runs it unless the server does, so set it up once:

1. Set `CRON_SECRET` in the app's environment (make one with `openssl rand -hex 32`) and restart the app.
2. Run `crontab -e` on the server and add this line, with your secret, and your port if it isn't 3000:

   ```
   0 3 * * * curl -sS --fail-with-body -H "Authorization: Bearer YOUR_CRON_SECRET" http://127.0.0.1:3000/api/cron/delete-accounts 2>&1 | logger -t gitpath-deletion
   ```

3. Run the `curl` part by hand once. It should print something like `{"deleted":0,"failed":0}`.

Each run leaves its result in the system log: `journalctl -t gitpath-deletion`.

## Built with

Next.js 15, React 19, TypeScript, Tailwind CSS, PostgreSQL with Prisma, NextAuth, tree-sitter, QuickJS,
ts-morph, and the Claude API. BullMQ and Redis are optional.

```
app/                 Pages and API routes
components/          React components
lib/
├── logic/           The logic engine: reads code, recognizes ideas, runs examples, makes questions
│   ├── code/        Syntax trees, facts about a function, the rules
│   ├── run/         The sandbox and the recording of each step
│   └── patterns/    45 ideas, 142 LeetCode problems, and questions for each idea
├── lessons/         Writes lessons, checks quizzes, and gives feedback
├── ai/              The only way to a model: spending limits, saved answers, Claude or another provider
├── course/          Plans a course for a project or for pasted code
├── learning/        Answers, levels, reviews, and what to practice next
├── pipeline/        Imports a project
└── analyzer/        How the files of a project depend on each other
workers/             Imports from the queue, if you use one
prisma/              The database schema
scripts/             The local database, the pattern library, and the AI check
```

[understand.txt](understand.txt) goes through the files one by one.

### Commands

| | |
|---|---|
| `pnpm test` | All tests. None of them needs a database, a key or the internet. |
| `pnpm type-check` | TypeScript |
| `pnpm lint` | ESLint |
| `pnpm ai:check` | Two real lessons and an answer from the tutor with your key, and what they cost |
| `pnpm patterns:build` | Runs all examples again and saves their questions. Needed after a change in `lib/logic/patterns`. |
| `pnpm db:push` | Brings the database up to date with `prisma/schema.prisma` |

### API

| Method | Path | |
|---|---|---|
| `POST` | `/api/repositories` | Import a project from GitHub |
| `GET` | `/api/repositories/:id/status` | How far an import is, as a stream |
| `GET` | `/api/repositories`, `/api/repositories/:id` | Your projects |
| `POST` | `/api/snippets` | Turn pasted code into lessons |
| `DELETE` | `/api/snippets/:id` | Delete pasted code and its lessons |
| `GET` | `/api/lessons/:id` | A lesson, with its questions but not their answers |
| `POST` | `/api/lessons/:id/write` | Have a lesson written, if nobody has opened it before |
| `POST` | `/api/lessons/:id/explain` | Feedback on an explanation in your own words |
| `POST` | `/api/answers` | Answer a question |
| `POST` | `/api/problems/:number` | Mark a LeetCode problem as solved or stuck |
| `POST` | `/api/progress/complete-lesson` | Finish a lesson |
| `GET` | `/api/progress` | Your progress |
| `POST` | `/api/tutor` | Ask the tutor, as a stream |

## Security

See [SECURITY.md](SECURITY.md).
