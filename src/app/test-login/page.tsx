import { notFound } from "next/navigation"
import { TestLoginForm } from "./test-login-form"

export default function TestLoginPage() {
  if (process.env.NEXT_PUBLIC_TEST_MODE !== "true") {
    notFound()
  }
  return <TestLoginForm />
}
