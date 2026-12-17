// Writes one JSON object per line to stdout/stderr so log drains (e.g. Better Stack on Heroku)
// can filter and alert on fields such as `level`.

type LogLevel = 'debug' | 'info' | 'warn' | 'error';
type LogContext = Record<string, unknown>;

const serializeError = (error: unknown): unknown => {
    if (error instanceof Error) {
        return { name: error.name, message: error.message, stack: error.stack };
    }
    return error;
};

const write = (level: LogLevel, msg: string, context?: LogContext): void => {
    const entry: LogContext = { level, time: new Date().toISOString(), msg, ...context };
    if ('err' in entry) {
        entry.err = serializeError(entry.err);
    }

    let line: string;
    try {
        line = JSON.stringify(entry);
    } catch {
        line = JSON.stringify({ level, time: entry.time, msg, context: String(context) });
    }

    if (level === 'error' || level === 'warn') {
        console.error(line);
    } else {
        console.log(line);
    }
};

export const logger = {
    debug: (msg: string, context?: LogContext) => write('debug', msg, context),
    info: (msg: string, context?: LogContext) => write('info', msg, context),
    warn: (msg: string, context?: LogContext) => write('warn', msg, context),
    error: (msg: string, context?: LogContext) => write('error', msg, context),
};
