import type { ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { apiResourceUrl } from '../api'
import { useSiteSettings } from '../context/SiteSettingsContext'
import {
  FacebookIcon,
  InstagramIcon,
  LinkedinIcon,
  PinterestIcon,
  XIcon,
  YoutubeIcon,
} from './Icons'

const SOCIAL_ICONS: Record<string, ComponentType<{ className?: string; title?: string }>> = {
  instagram: InstagramIcon,
  facebook: FacebookIcon,
  pinterest: PinterestIcon,
  youtube: YoutubeIcon,
  twitter: XIcon,
  x: XIcon,
  linkedin: LinkedinIcon,
}

export default function SiteFooter() {
  const { settings } = useSiteSettings()
  const socialEntries = Object.entries(settings.social).filter(([, url]) => Boolean(url?.trim()))
  const showContact =
    settings.showContactInFooter &&
    Boolean(settings.contactEmail || settings.contactPhone || settings.contactAddress)

  return (
    <footer id="footer">
      <div className="wrap">
        <div className="foot">
          <div>
            <Link to="/" className="logo" aria-label={`${settings.siteName} home`}>
              {settings.footerUseLogo ? (
                <img
                  className="footer-logo-image"
                  src={apiResourceUrl(settings.logoUrl)}
                  alt={settings.siteName}
                />
              ) : (
                <>
                  <span className="line">MY</span>
                  <span className="line">
                    RARE<small>STORE</small>
                  </span>
                </>
              )}
            </Link>
            <p className="tag-line">{settings.footerTagline || settings.tagline}</p>
            {showContact ? (
              <div className="footer-contact">
                {settings.contactEmail ? (
                  <a href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a>
                ) : null}
                {settings.contactPhone ? (
                  <a href={`tel:${settings.contactPhone.replace(/\s+/g, '')}`}>
                    {settings.contactPhone}
                  </a>
                ) : null}
                {settings.contactAddress ? <p>{settings.contactAddress}</p> : null}
              </div>
            ) : null}
          </div>
          {settings.footerColumns.map((col) => (
            <div key={col.title}>
              <h5>{col.title}</h5>
              <ul>
                {col.links.map((link) => (
                  <li key={`${col.title}-${link.label}-${link.href}`}>
                    <Link to={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="legal">
        <div className="wrap legal-inner">
          {settings.showSocialInFooter && socialEntries.length > 0 ? (
            <div className="social" aria-label="Social media">
              {socialEntries.map(([key, url]) => {
                const Icon = SOCIAL_ICONS[key]
                return (
                  <a key={key} href={url} target="_blank" rel="noreferrer" aria-label={key}>
                    {Icon ? <Icon /> : key.slice(0, 2).toUpperCase()}
                  </a>
                )
              })}
            </div>
          ) : (
            <span />
          )}
          <span>{settings.copyrightText}</span>
        </div>
      </div>
    </footer>
  )
}
