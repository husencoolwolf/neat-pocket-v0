# Personal Finance Web App

This is a Personal Finance Web App built with Next.js, Node.js, and MongoDB, designed to help users track their income, expenses, budgets, and savings.

## Table of Contents
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Environment Variables](#environment-variables)
  - [Database Initialization](#database-initialization)
- [Project Structure](#project-structure)
- [API Endpoints](#api-endpoints)

## Features

### Authentication
- User registration and login with email and password.
- Secure password hashing using `bcryptjs`.
- Session management with JWT (JSON Web Tokens) stored in HTTP-only cookies.

### Transactions
- Record income and expense transactions.
- Categorize transactions with parent and user-defined sub-categories.

### Budgeting
- Set budgets for various periods (Monthly, Weekly, Daily, Annually, On-demand).
- Compare budget against actual expenses.

### Savings (Tabungan)
- Create and manage saving pockets.
- "Auto-deduct from Main Wallet" feature for seamless saving.

### Dashboard
- Visualize financial data (Income flow, Expense breakdown, Savings progress) using Chart.js.

## Tech Stack

- **Frontend:** Next.js 14+ (App Router), React, SWR for data fetching.
- **UI Framework:** Ant Design (antd).
- **Visualization:** Chart.js (via `react-chartjs-2`).
- **Backend:** Node.js (Next.js API Routes).
- **Database:** MongoDB 7 (Mongoose).
- **Authentication:** Custom JWT + `bcryptjs`.
- **Deployment:** Firebase Hosting.

## Getting Started

### Prerequisites
- Node.js (LTS version recommended)
- npm or Yarn
- MongoDB 7 instance (local or cloud-hosted)

### Installation

1.  **Clone the repository:**
    ```bash
    git clone <repository-url>
    cd personal-finance-app
    ```
2.  **Install dependencies:**
    ```bash
    npm install
    # or
    yarn install
    ```

### Environment Variables

Create a `.env.development` file in the root directory based on `.env.example`:

```
MONGODB_URI=mongodb://username:password@host:port/databaseName
MONGODB_USERNAME=your_mongodb_username
MONGODB_PASSWORD=your_mongodb_password
JWT_SECRET=your_jwt_secret_key
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=admin_password
```

-   `MONGODB_URI`: Your MongoDB connection string. Ensure it includes `username` and `password` placeholders if you are using `MONGODB_USERNAME` and `MONGODB_PASSWORD` variables.
-   `MONGODB_USERNAME`: Username for MongoDB authentication.
-   `MONGODB_PASSWORD`: Password for MongoDB authentication.
-   `JWT_SECRET`: A strong, random string for signing JWTs.
-   `ADMIN_EMAIL`: Email for the initial admin user.
-   `ADMIN_PASSWORD`: Password for the initial admin user.

For production, create a `.env.production` file or set these variables in your deployment environment (e.g., Firebase Console).

### Database Initialization

Run the `init_db.js` script to connect to MongoDB, apply schema validations, and create an initial admin user:

```bash
node init_db.js
```

### Running the Development Server

```bash
npm run dev
# or
yarn dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

### Running the Production Backend (Locally)

1.  **Build the Next.js application:**
    ```bash
    npm run build
    ```
2.  **Start the production server:**
    ```bash
    npm run start
    ```

## Project Structure

-   `src/app/`: Next.js App Router pages and API routes.
    -   `api/auth/`: Authentication API endpoints.
        -   `login/route.js`: Handles user login.
        -   `register/route.js`: Handles user registration.
-   `src/lib/`: Utility functions.
    -   `dbConnect.js`: Centralized MongoDB connection utility.
-   `src/models/`: Mongoose schemas and models.
    -   `User.js`: User schema.
    -   `Category.js`: Category schema.
    -   `Transaction.js`: Transaction schema.
    -   `Budget.js`: Budget schema.
    -   `Saving.js`: Saving pocket schema.
-   `init_db.js`: Standalone script for database initialization.
-   `SESSION.md`: Detailed log of development sessions.

## API Endpoints

-   `POST /api/auth/register`: Register a new user.
-   `POST /api/auth/login`: Log in a user and receive a JWT token.
