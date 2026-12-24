/** Does nothing: the API knows who is asking. AppContext still calls it; delete both together. */
export function setIdentityKey(_userId: string | null): void {}
