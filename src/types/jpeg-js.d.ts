declare module 'jpeg-js' {
    export function decode(
        buffer: Uint8Array,
        options?: { useTArray?: boolean },
    ): { width: number; height: number; data: Uint8Array };
}
