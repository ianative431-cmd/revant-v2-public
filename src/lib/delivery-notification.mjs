// One assignment event is also sent to the buyer and shop. Only the assigned
// driver should be sent to the driver workspace.
export function driverNotification(data, driverId) {
  if (!driverId) return null;
  if (
    data.kind === "delivery_request" ||
    (data.kind === "delivery_assigned" && data.driver_id === driverId)
  ) {
    return "/compte/livraisons?vue=livreur";
  }
  return null;
}
