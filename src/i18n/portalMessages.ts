import { useSyncExternalStore } from 'react'
import { tianshuLocale } from '../bridge/tianshuLocale'

export type SupportedLocale = 'zh-CN' | 'en-US'

export function normalizeLocale(raw?: string): SupportedLocale {
  return raw?.toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'
}

export function usePortalLocale() {
  const snap = useSyncExternalStore(tianshuLocale.subscribe, tianshuLocale.getSnapshot)
  const locale = normalizeLocale(snap.locale)
  const isEn = locale === 'en-US'
  return {
    locale,
    isEn,
    changing: snap.changing,
    locales: snap.locales,
    setLocale: (next: SupportedLocale) => tianshuLocale.select(next),
  }
}

export function bizDisplayName(bizCode: string, isEn: boolean): string {
  const code = (bizCode || 'ziwei').toLowerCase()
  if (code === 'ziwei') return isEn ? 'Ziwei (ziwei)' : '紫微 (ziwei)'
  return bizCode
}

export function appDisplayName(appCode: string, fallbackName: string, isEn: boolean): string {
  const map: Record<string, { zh: string; en: string }> = {
    tianquan: { zh: '天权 · 身份与权限治理', en: 'Tianquan · Identity & IAM' },
    tianshu: { zh: '天枢 · 配置与注册中心', en: 'Tianshu · Config & Registry' },
    yuheng: { zh: '玉衡 · API 网关', en: 'Yuheng · API Gateway' },
    yaoguang: { zh: '瑶光 · 知识库与 Wiki', en: 'Yaoguang · Knowledge & Wiki' },
    tianji: { zh: '天机 · 流程编排', en: 'Tianji · Process Orchestration' },
    tianxuan: { zh: '天璇 · 动态线程池治理', en: 'Tianxuan · Thread Pool Governance' },
  }
  const hit = map[appCode]
  if (hit) return isEn ? hit.en : hit.zh
  return fallbackName || appCode
}
