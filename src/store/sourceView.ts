import { create } from 'zustand';

/** The page whose Markdown source is on show, or null. */
export const useSourceView = create<{ pageId: string | null }>(() => ({ pageId: null }));
export const openSourceView = (pageId: string) => useSourceView.setState({ pageId });
export const closeSourceView = () => useSourceView.setState({ pageId: null });
