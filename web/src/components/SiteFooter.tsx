import { Link } from 'react-router-dom'
import { footerLinks } from '../data/home'

const linkMap: Record<string, string> = {
  'The Rare Universe': '/',
  'Shop All': '/shop',
  'Fresh Discoveries': '/shop?filter=New+Arrivals',
  'The Gift Galaxy': '/shop?filter=Gifts',
  'Our Story': '/#categories',
}

export default function SiteFooter() {
  return (
    <footer id="footer">
      <div className="wrap">
        <div className="foot">
          <div>
            <Link to="/" className="logo">
              <span className="line">MY</span>
              <span className="line">
                RARE<small>STORE</small>
              </span>
            </Link>
            <p className="tag-line">
              Ordinary Ends Here. A little weird, a lot wonderful. Discover the unexpected.
            </p>
          </div>
          {footerLinks.map((col) => (
            <div key={col.title}>
              <h5>{col.title}</h5>
              <ul>
                {col.links.map((link) => {
                  const href = linkMap[link]
                  return (
                    <li key={link}>
                      {href ? (
                        <Link to={href}>{link}</Link>
                      ) : (
                        <a href="#">{link}</a>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="legal">
        <div className="wrap legal-inner">
          <div className="social" aria-label="Social media">
            <a href="#" aria-label="Instagram">
              IG
            </a>
            <a href="#" aria-label="Facebook">
              FB
            </a>
            <a href="#" aria-label="Pinterest">
              PI
            </a>
            <a href="#" aria-label="YouTube">
              YT
            </a>
          </div>
          <span>© 2026 My Rare Store. Made for curious minds.</span>
        </div>
      </div>
    </footer>
  )
}
