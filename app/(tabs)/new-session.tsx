import { useEffect } from 'react';
import { router } from 'expo-router';

// This route is action-only. The tab press itself opens capture.
// If navigation state restores this route directly, send the user home instead.
export default function NewSessionTab() {
    useEffect(() => { router.replace('/(tabs)' as any); }, []);
    return null;
}
