# Contributing to Claude Quota Monitor

First off, thank you for considering contributing to Claude Quota Monitor! It's people like you that make open-source tools great.

## How to Contribute

### 1. Reporting Bugs

If you find a bug, please open an issue on GitHub. Include as much detail as possible:

- Your OS and VS Code version.
- Steps to reproduce the issue.
- Any relevant logs (found in `View -> Output -> Claude Quota Monitor`).

### 2. Suggesting Enhancements

Have an idea for a new feature? We'd love to hear it! Open an issue describing:

- What the feature is.
- Why it would be useful.
- How you think it should work.

### 3. Submitting Pull Requests

If you want to write code and fix a bug or add a feature yourself:

1. **Fork the repository** to your own GitHub account.
2. **Clone the project** to your local machine.
3. **Create a new branch** for your feature or bugfix:

   ```bash
   git checkout -b feature/my-awesome-feature
   ```

4. **Make your changes**. Ensure your code follows the existing style and that you've added comments where necessary.
5. **Compile and test** your changes locally:

   ```bash
   npm install
   npm run compile
   ```

   Press `F5` in VS Code to run the Extension Development Host and test your feature.

6. **Commit your changes** using clear and descriptive commit messages.
7. **Push to your fork** and submit a **Pull Request** to the `main` branch of this repository.

## Development Setup

- Ensure you have **Node.js** and **npm** installed.
- The extension is written in **TypeScript**. All source code is located in the `src/` directory.
- We use `eslint` and `prettier` for code formatting. Please ensure your code passes the linting checks before submitting a PR.

Thank you for contributing!
