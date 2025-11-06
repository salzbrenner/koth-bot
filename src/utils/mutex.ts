/**
 * Simple in-memory mutex for preventing race conditions on game claims
 */
class Mutex {
    private locks = new Map<string, Promise<void>>()

    async acquire(key: string): Promise<() => void> {
        // Wait for any existing lock on this key
        while (this.locks.has(key)) {
            await this.locks.get(key)
        }

        // Create a new lock
        let release: () => void
        const lock = new Promise<void>((resolve) => {
            release = resolve
        })

        this.locks.set(key, lock)

        // Return the release function
        return () => {
            this.locks.delete(key)
            release!()
        }
    }

    async runExclusive<T>(key: string, fn: () => Promise<T>): Promise<T> {
        const release = await this.acquire(key)
        try {
            return await fn()
        } finally {
            release()
        }
    }
}

export const gameMutex = new Mutex()
