release: npm run migrate
web: MALLOC_ARENA_MAX=${MALLOC_ARENA_MAX:-2} node --max-old-space-size=${NODE_MAX_OLD_SPACE_SIZE:-320} --max-semi-space-size=16 node_modules/next/dist/bin/next start
