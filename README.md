# Bahin: Fair-Share Expense and Chore Manager

Bahin helps housemates and groups keep shared expenses and chores organized. It is designed for students living in boarding houses or dorms, families, barkadas, and other groups that share costs. Members can record bills, see each person's fair share, and find a small set of payments to settle outstanding balances. A rotating chore list helps make household responsibilities visible and balanced.

## Features

- Create a house and add members with roles.
- Record expenses with a category, amount, payer, and participants.
- Split expenses equally, by days present, by usage, or by custom weights.
- Review member balances and suggested settlement payments.
- Rotate weekly chores and review activity history, fairness, and monthly spending.
- Demonstrate payment tracking and escalating reminders. Payments and notifications are simulated; Bahin does not move money or send messages.

## Technology and Data

- Frontend: HTML, CSS, and JavaScript classes.
- Backend: Node.js serverless API.
- Database: MySQL, with each household stored as JSON using the schema in `database/schema.sql`.
- The app saves a browser copy and syncs with MySQL when the API is configured. Browser storage provides a fallback when the database is unavailable.

## Deployment

1. Create a MySQL database reachable by Vercel. Vercel does not host MySQL databases.
2. Set `DATABASE_URL` in your shell using the format in `.env.example`, then run `npm run db:setup` to create the table.
3. Import the repository into Vercel and add `DATABASE_URL` to the project's environment variables. No build command is required.
