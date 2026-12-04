import { resolveDefaultStaticPath } from './config.js'

const OS_CONFIGS = [
  { name: 'Ubuntu', image: 'os-ubuntu.svg', keywords: ['ubuntu', 'elementary'] },
  { name: 'Debian', image: 'os-debian.svg', keywords: ['debian', 'debian gnu/linux', 'deb'] },
  { name: 'CentOS', image: 'os-centos.svg', keywords: ['centos', 'cent os'] },
  { name: 'AlmaLinux', image: 'os-alma.svg', keywords: ['alma', 'almalinux'] },
  { name: 'Rocky Linux', image: 'os-rocky.svg', keywords: ['rocky', 'rocky linux'] },
  { name: 'Alpine Linux', image: 'os-alpine.webp', keywords: ['alpine', 'alpine linux'] },
  { name: 'Arch Linux', image: 'os-arch.svg', keywords: ['arch', 'archlinux', 'arch linux'] },
  { name: 'macOS', image: 'os-macos.svg', keywords: ['macos', 'mac os', 'darwin', 'os x'] },
  { name: 'Windows', image: 'os-windows.svg', keywords: ['windows', 'win32', 'win64', 'win10', 'win11', 'win server', 'microsoft'] },
  { name: 'Fedora', image: 'os-fedora.svg', keywords: ['fedora'] },
  { name: 'Red Hat', image: 'os-redhat.svg', keywords: ['redhat', 'rhel', 'red hat'] },
  { name: 'openSUSE', image: 'os-openSUSE.svg', keywords: ['opensuse', 'open suse', 'suse'] },
  { name: 'Kali Linux', image: 'os-kail.svg', keywords: ['kail', 'kali', 'kali linux'] },
  { name: 'OpenWrt', image: 'os-openwrt.svg', keywords: ['openwrt', 'open wrt', 'open-wrt', 'qwrt', 'kwrt', 'immortalwrt', 'immortal'] },
  { name: 'iStoreOS', image: 'os-istore.png', keywords: ['istore', 'istoreos', 'istore os'] },
  { name: 'NixOS', image: 'os-nix.svg', keywords: ['nixos', 'nix os', 'nix'] },
  { name: 'Gentoo', image: 'os-gentoo.svg', keywords: ['gentoo'] },
  { name: 'Linux Mint', image: 'os-mint.svg', keywords: ['mint', 'linux mint'] },
  { name: 'Manjaro', image: 'os-manjaro-.svg', keywords: ['manjaro'] },
  { name: 'Armbian', image: 'os-armbian.png', keywords: ['armbox', 'armbian'] },
  { name: 'Synology DSM', image: 'os-synology.ico', keywords: ['synology', 'dsm', 'synology dsm'] },
  { name: 'Proxmox VE', image: 'os-proxmox.ico', keywords: ['proxmox', 'proxmox ve', 'pve'] },
  { name: 'Alibaba Cloud', image: 'os-alibaba.svg', keywords: ['alibaba', 'aliyun', 'alinux', 'anolis', 'openanolis', '阿里', '龙蜥'] },
  { name: 'OpenCloudOS', image: 'os-opencloud.svg', keywords: ['opencloud', 'opencloudos', 'opencloud os'] },
  { name: 'Oracle Linux', image: 'os-oracle.svg', keywords: ['oracle', 'oracle linux'] }
]

const DEFAULT_OS = { name: 'Linux', image: 'os-unknown.svg' }

export function findOSConfig(osStr) {
  const normalized = String(osStr || '').toLowerCase().trim()
  if (!normalized) return DEFAULT_OS
  for (const item of OS_CONFIGS) {
    if (item.keywords.some((kw) => normalized.includes(kw))) {
      return item
    }
  }
  return DEFAULT_OS
}

export function getOSIconUrl(osStr, apiIndex = 0) {
  const cfg = findOSConfig(osStr)
  return resolveDefaultStaticPath(`/os-icons/${cfg.image}`, apiIndex)
}

export function getUnknownOSIconUrl(apiIndex = 0) {
  return resolveDefaultStaticPath('/os-icons/os-unknown.svg', apiIndex)
}

export function getShortOSName(osStr) {
  const raw = String(osStr || '').trim()
  if (!raw) return 'Unknown'
  return raw
    .replace(/\s+gnu\/linux(?=\s|$)/gi, '')
    .replace(/\s+linux(?=\s|$)/gi, '')
    .replace(/\s+/g, ' ')
    .trim() || raw
}

export function normalizeFlagCode(region) {
  const code = String(region || '').trim().toUpperCase()
  if (!code) return 'xx'
  if (code === 'UK') return 'gb'
  if (code === 'TW') return 'cn'
  return code.toLowerCase()
}

export function getFlagIconUrl(region, apiIndex = 0) {
  const code = normalizeFlagCode(region)
  return resolveDefaultStaticPath(`/flags/${code}.svg`, apiIndex)
}

export function getFallbackFlagUrl(apiIndex = 0) {
  return resolveDefaultStaticPath('/flags/xx.svg', apiIndex)
}
