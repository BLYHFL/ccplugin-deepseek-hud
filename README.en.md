# ccplugin1-deep-seekbalance

Real-time DeepSeek API Balance HUD Tool

## Project Overview

This is a HUD (Heads-Up Display) tool that displays your DeepSeek API account balance in real-time within the terminal. It fetches account information from the DeepSeek API, monitors your usage quota and remaining balance, and presents it visually in the terminal.

## Features

- **Real-time Balance Query**: Automatically retrieves DeepSeek API account balance information
- **Caching Mechanism**: Locally caches balance data to reduce API request frequency
- **Visual Progress Bar**: Displays quota usage with an intuitive progress bar
- **Color Coding**: Automatically switches colors based on balance percentage (green → yellow → red)
- **Environment Variable Configuration**: Supports configuring API Key via environment variables
- **Configuration File Support**: Allows custom settings to be loaded from a configuration file

## Core Modules

| Module | Description |
|--------|-------------|
| `src/balance.ts` | API balance retrieval and cache management |
| `src/config.ts` | Configuration loading and environment variable handling |
| `src/index.ts` | Main program entry point and rendering loop |
| `src/render/` | Terminal UI rendering components |
| `src/types.ts` | TypeScript type definitions |

## Installation

```bash
npm install
```

## Build

```bash
npm run build
```

Or run directly with ts-node:

```bash
npx ts-node src/index.ts
```

## Usage

### Configure API Key

You can configure your DeepSeek API Key using one of the following methods:

**Method 1: Environment Variable (Recommended)**

```bash
export DEEPSEEK_API_KEY=your_api_key_here
```

**Method 2: Configuration File**

Create a `config.json` file in the project root directory:

```json
{
  "apiKey": "your_api_key_here"
}
```

### Run the Program

```bash
node dist/index.js
```

Or run directly from the source directory:

```bash
npx ts-node src/index.ts
```

## Output Example

When running, the program displays balance information in the terminal similar to the following:

```
DeepSeek API Balance: ████████░░ 80% Remaining
API Quota: $10.00 / $12.50
```

The progress bar automatically adjusts color based on balance percentage:
- Green (>50%): Sufficient balance
- Yellow (20%-50%): Low balance
- Red (<20%): Critical balance