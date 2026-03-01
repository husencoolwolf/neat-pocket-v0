# Neat Pocket V1 Project Summary

## Project Overview
Neat Pocket V1 is a personal finance management application built with Next.js. The app allows users to manage their finances, including categories, subcategories, and wallets. It features user authentication with JWT and a structured backend using MongoDB with Mongoose models.

## Technology Stack
- **Frontend**: Next.js 16.1.1, React 19.2.3, Redux Toolkit
- **Backend**: Next.js API Routes, MongoDB, Mongoose
- **Authentication**: JWT (JSON Web Tokens)
- **Styling**: Custom CSS

## Project Structure
```
/src
├── app/
│   ├── api/
│   │   ├── auth/
│   │   │   ├── me/route.js
│   │   │   └── logout/route.js
│   │   ├── categories/route.js
│   │   └── subcategories/
│   │       ├── [id]/route.js
│   │       └── route.js
│   ├── settings/
│   │   ├── categories/page.js
│   │   └── wallets/page.js
│   ├── dashboard/page.js
│   └── globals.css
├── components/
│   ├── AuthGuard.js
│   └── useAuth.js
├── lib/
│   └── dbConnect.js
├── models/
│   ├── Category.js
│   ├── Subcategory.js
│   └── User.js
├── store/
│   ├── slices/
│   │   ├── authSlice.js
│   │   └── categorySlice.js
│   └── store.js
└── utils/
    └── db.js
```

## Key Components

### Authentication
- **AuthGuard**: Protects routes that require authentication
- **useAuth Hook**: Provides user authentication state and loading status
- **JWT Handling**: Includes expired token detection and automatic logout

### Models
- **User**: Handles user authentication and profile data
- **Category**: Manages parent categories (income/expense types)
- **Subcategory**: Linked to parent categories, user-specific
- **Saving**: Defined for creating saving pockets with target/current amounts and auto-deduct feature

### Redux Slices
- **authSlice**: Manages user authentication state, login, logout, and fetch user
- **categorySlice**: Handles parent and subcategory data, includes async thunks for CRUD operations

## API Endpoints

### Auth
- `GET /api/auth/me`: Fetches current user, handles expired JWT
- `POST /api/auth/logout`: Clears server-side cookies and logs out user

### Categories
- `GET /api/categories`: Fetches all parent categories

### Subcategories
- `GET /api/subcategories`: Fetches user-specific subcategories with populated parent categories
- `POST /api/subcategories`: Creates new subcategory
- `PUT /api/subcategories/[id]`: Updates subcategory
- `DELETE /api/subcategories/[id]`: Deletes subcategory

## Recent Changes

### 1. Category Migration
- **Task**: Migrated hardcoded `PARENT_CATEGORIES` from constants to database
- **Files Modified**: 
  - Created `src/models/Category.js`
  - Created `src/app/api/categories/route.js`
  - Modified `src/app/settings/categories/page.js` to fetch from API
  - Updated `src/store/slices/categorySlice.js` to fetch parent categories
  - Deleted `src/constants/categories.js` (no longer needed)

### 2. Subcategory Creation Fix
- **Issue**: Validation errors when creating subcategories
- **Fix**: 
  - Updated payload key from `category` to `parentCategory`
  - Added user ID validation in frontend
  - Added `.populate('parentCategory')` to subcategory fetch endpoint

### 3. UI Improvements
- **Input/Select Background**: Set white background for all inputs/selects in globals.css
- **Dropdown Enhancements**: Added default "Select a category" option and required attribute

### 4. JWT Expired Handling
- **Backend**: Added `TokenExpiredError` check in `/api/auth/me/route.js`
- **Frontend**: Updated `authSlice.js` to handle 401 responses by logging out
- **Cookie Management**: Added client-side cookie removal on logout

## Pending Tasks

1. **Saving Model Implementation**: Complete the Saving model functionality
2. **Wallet Management**: Enhance wallet settings page
3. **Dashboard Features**: Implement dashboard metrics and visualizations
4. **Form Validation**: Add comprehensive form validation for all inputs
5. **Testing**: Write unit and integration tests
6. **Responsive Design**: Ensure mobile responsiveness

## Notes for Future Development

1. **Database**: Uses MongoDB with Mongoose ORM. Connect via `lib/dbConnect.js`
2. **Authentication**: JWT stored in httpOnly cookie. Use `useAuth` hook for authentication state
3. **API Structure**: Follow existing patterns for new endpoints
4. **State Management**: Use Redux Toolkit for global state, especially for async operations
5. **Styling**: Global CSS in `globals.css`, component-specific styles inline or via CSS modules
6. **Environment Variables**: Ensure proper handling of secrets (not committed to repo)

## Progress Status

- ✅ User Authentication (login, logout, JWT handling)
- ✅ Category Model and API
- ✅ Subcategory CRUD Operations
- ✅ Settings Pages (Categories, Wallets)
- ⏳ Saving Model Implementation
- ⏳ Dashboard Development

This summary provides a foundation for understanding the project's context, structure, and current progress. For detailed implementation specifics, refer to individual files and their commit history.