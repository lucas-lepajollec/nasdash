/** The Proxmox guests whose stop was asked from NasDash (`<connection>:<guest>`): watched again once they run. */
const store = globalThis as typeof globalThis & { __notificationGuestStops?: Set<string> };
export const guestStopWanted = (store.__notificationGuestStops ??= new Set<string>());
