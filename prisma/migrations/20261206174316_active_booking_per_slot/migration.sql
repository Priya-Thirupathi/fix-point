-- At most one CONFIRMED booking per slot. Cancelled bookings don't count, so cancelling releases the slot.
-- This index, not application code, is what guarantees that when two people book the same slot at the
-- same moment exactly one succeeds: the second INSERT fails with a unique violation (Prisma P2002).
-- Prisma's schema language can't express a partial index, so it lives only in this migration.
CREATE UNIQUE INDEX "booking_one_confirmed_per_slot"
  ON "Booking" ("slotId")
  WHERE "status" = 'CONFIRMED';
