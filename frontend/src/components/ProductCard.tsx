import { Link } from 'react-router-dom'
import { apiResourceUrl } from '../api'
import { discountPct, formatInr, type Product } from '../data/home'
import { useCart } from '../context/CartContext'
import { useWishlist } from '../context/WishlistContext'
import { CartIcon, HeartIcon } from './Icons'

type Props = {
  product: Product
  showBadge?: boolean
}

export default function ProductCard({ product, showBadge }: Props) {
  const { addToCart } = useCart()
  const { isWishlisted, toggleWishlist } = useWishlist()
  const liked = isWishlisted(product.name)
  const off = discountPct(product.price, product.mrp)

  return (
    <article className="card">
      <div className={`thumb ${product.bg}`}>
        {showBadge && <span className="disc-badge">-{off}%</span>}
        <Link to={`/product/${product.slug}`}>
          <img src={apiResourceUrl(product.image)} alt={product.name} />
        </Link>
        <button
          className={`heart${liked ? ' on' : ''}`}
          type="button"
          aria-label={liked ? `Remove ${product.name} from wishlist` : `Save ${product.name}`}
          onClick={() => toggleWishlist(product.name)}
        >
          <HeartIcon filled={liked} />
        </button>
      </div>
      <h4>
        <Link to={`/product/${product.slug}`}>{product.name}</Link>
      </h4>
      <div className="price">
        <b>{formatInr(product.price)}</b>
        <s>{formatInr(product.mrp)}</s>
        {!showBadge && <em>-{off}%</em>}
      </div>
      <button className="add" type="button" onClick={() => addToCart(product.name, 1, product.slug)}>
        <CartIcon /> Add to Cart
      </button>
    </article>
  )
}
