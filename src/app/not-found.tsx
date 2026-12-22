'use client'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** 없는 주소는 소개 페이지로 보낸다 */
export default function NotFound() {
  const router = useRouter()
  useEffect(() => router.replace('/'), [router])
  return null
}
