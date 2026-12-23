export class OrderBookingError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "OrderBookingError"
  }
}
