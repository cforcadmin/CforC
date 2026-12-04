import type { Config } from 'jest'

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
  },
  // Τα `.test.tsx` είναι tests components. Το περιβάλλον ΜΕΝΕΙ 'node' για όλους:
  // τα 116 suites δεν χρειάζονται DOM και το jsdom τα επιβράδυνε χωρίς λόγο.
  // Όποιο αρχείο θέλει DOM το δηλώνει μόνο του με docblock:
  //     /** @jest-environment jsdom */
  // και φέρνει τους matchers με `import '@testing-library/jest-dom'` — ΟΧΙ
  // καθολικό setupFilesAfterEnv, που θα τους φόρτωνε και στα 116 χωρίς DOM.
  testMatch: ['**/__tests__/**/*.test.ts', '**/__tests__/**/*.test.tsx'],
  testPathIgnorePatterns: ['/node_modules/', '/__tests__/integration/'],
  setupFiles: ['<rootDir>/__tests__/setup.ts'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', {
      tsconfig: 'tsconfig.json',
    }],
  },
}

export default config
