/**
 * The one way a database asks a model to fill an "AI autofill" property. The core app never imports the AI add-on: the add-on calls
 * `setAutofill` while it is on, and a property shows its Fill button only while something is registered.
 */
import { create } from 'zustand';

export type Autofill = (prompt: string, rowText: string) => Promise<string>;
export const useAutofill = create<{ run: Autofill | null }>(() => ({ run: null }));
export const setAutofill = (run: Autofill | null) => useAutofill.setState({ run });
