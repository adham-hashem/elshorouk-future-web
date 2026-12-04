"use server";
import { act } from "@/lib/action";

export async function enrollStudent(fd: FormData) {
  return act("enroll", fd);
}

export async function setEnrollmentStatus(id: string, status: "active" | "completed" | "cancelled") {
  return act("enrollment-status", { id, status });
}

export async function saveInstallment(fd: FormData) {
  return act("installment-save", fd);
}

export async function deleteInstallment(id: string) {
  return act("installment-delete", { id });
}

export async function createOrder(fd: FormData) {
  return act<string>("order-create", fd);
}

export async function cancelOrder(id: string, reason?: string) {
  return act("order-cancel", { id, reason });
}

export async function confirmOrder(fd: FormData) {
  return act<string>("order-confirm", fd);
}

export async function recordPayment(fd: FormData) {
  return act<string>("payment-record", fd);
}

export async function voidPayment(id: string, reason?: string) {
  return act("payment-void", { id, reason });
}
