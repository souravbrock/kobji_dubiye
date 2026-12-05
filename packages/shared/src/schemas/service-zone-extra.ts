export const TRANSPORT_MODES = ['BICYCLE', 'BIKE', 'SCOOTER', 'CAR', 'VAN'] as const;
export type TransportModeValue = (typeof TRANSPORT_MODES)[number];
