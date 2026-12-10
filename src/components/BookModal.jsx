import { useEffect, useRef, useState, useCallback } from "react"
import { X } from "lucide-react"
import "./BookModal.css"

function formatDate(dateStr) {
	if (!dateStr) return ""
	const date = new Date(dateStr)
	return date.toLocaleDateString("en-US", {
		month: "long",
		year: "numeric",
	})
}

export function BookModal({
	book,
	isOpen,
	onClose,
	originPosition,
	onNavigate,
	hasPrev,
	hasNext,
}) {
	const [animationPhase, setAnimationPhase] = useState("idle") // idle, lifting, opening, open, closing
	const [imageError, setImageError] = useState(false)
	const [isTransitioning, setIsTransitioning] = useState(false)
	const [displayedBook, setDisplayedBook] = useState(book)
	const [foundFallbackOrigin, setFoundFallbackOrigin] = useState(false)
	// Width the fixed modal lays out in, read on mount before the body scroll
	// lock. Unlike window.innerWidth it excludes a classic scrollbar, whose
	// gutter stays reserved (scrollbar-gutter: stable), so the book lines up
	// with its shelf card instead of landing half a scrollbar to the left.
	const [layoutWidth] = useState(() => document.documentElement.clientWidth)
	const modalRef = useRef(null)
	const isClosingRef = useRef(false)
	const timersRef = useRef({
		lift: null,
		open: null,
		close: null,
		transition: null,
	})

	// Handle book change transition - fade out, swap, fade in
	useEffect(() => {
		if (book?.id !== displayedBook?.id && animationPhase === "open") {
			// Start fade out
			setIsTransitioning(true)

			// After fade out, swap the book and fade in
			timersRef.current.transition = setTimeout(() => {
				setDisplayedBook(book)
				setImageError(false)
				// Small delay before fade in
				setTimeout(() => {
					setIsTransitioning(false)
				}, 30)
			}, 100) // Fade out duration

			return () => clearTimeout(timersRef.current.transition)
		} else if (!displayedBook && book) {
			// Initial book set
			setDisplayedBook(book)
		}
	}, [book, displayedBook, animationPhase])

	const handleClose = useCallback(() => {
		if (isClosingRef.current) return
		isClosingRef.current = true

		// Clear any pending open timers
		clearTimeout(timersRef.current.lift)
		clearTimeout(timersRef.current.open)

		// Faster close if interrupting mid-animation or on mobile
		const isInterrupting =
			animationPhase === "lifting" || animationPhase === "opening"
		const isMobile = window.innerWidth <= 600
		const closeTime = isMobile ? 200 : isInterrupting ? 350 : 750

		// If no origin (after navigation), find the current book's position
		if (!originPosition && book?.id && modalRef.current) {
			const bookCard = document.querySelector(`[data-book-id="${book.id}"]`)
			if (bookCard) {
				const rect = bookCard.getBoundingClientRect()
				const isInView = rect.top >= 0 && rect.bottom <= window.innerHeight

				// Scroll into view if needed
				if (!isInView) {
					bookCard.scrollIntoView({ behavior: "instant", block: "center" })
				}

				// Get updated position after potential scroll
				const updatedRect = bookCard.getBoundingClientRect()
				const cardCenterX = updatedRect.left + updatedRect.width / 2
				const cardCenterY = updatedRect.top + updatedRect.height / 2
				const centerX = layoutWidth / 2
				const centerY = window.innerHeight / 2

				// Calculate new origin offset (2:3 single book, matching CSS)
				// Height-first: use 92vh (max 1000px), then derive width from 2:3 ratio
				const modalHeight = Math.min(window.innerHeight * 0.92, 1000)
				const modalWidth = modalHeight * (2 / 3)
				const newScale = Math.min(updatedRect.width / modalWidth, 0.85)
				const modalHeightAtScale = modalHeight * newScale
				const heightDiff = modalHeightAtScale - updatedRect.height

				// Book is centered, no offset needed for cover position
				const newOffsetX = cardCenterX - centerX
				const newOffsetY = cardCenterY - centerY + heightDiff / 2

				// Update CSS variables for close animation
				modalRef.current.style.setProperty("--origin-x", `${newOffsetX}px`)
				modalRef.current.style.setProperty("--origin-y", `${newOffsetY}px`)
				modalRef.current.style.setProperty("--origin-scale", newScale)
				setFoundFallbackOrigin(true)
			}
		}

		setAnimationPhase(isInterrupting ? "closing-fast" : "closing")
		timersRef.current.close = setTimeout(() => {
			setAnimationPhase("idle")
			isClosingRef.current = false
			onClose()
		}, closeTime)
	}, [onClose, animationPhase, originPosition, book?.id, layoutWidth])

	// Handle opening the modal
	useEffect(() => {
		if (isOpen && animationPhase === "idle" && !isClosingRef.current) {
			setImageError(false) // Reset image error state
			setAnimationPhase("lifting")

			// Use faster timing on mobile (no 3D book animation)
			const isMobile = window.innerWidth <= 600
			const liftDelay = isMobile ? 50 : 450
			const openDelay = isMobile ? 200 : 1000

			timersRef.current.lift = setTimeout(() => {
				if (!isClosingRef.current) {
					setAnimationPhase("opening")
				}
			}, liftDelay)

			timersRef.current.open = setTimeout(() => {
				if (!isClosingRef.current) {
					setAnimationPhase("open")
				}
			}, openDelay)
		}

		return () => {
			clearTimeout(timersRef.current.lift)
			clearTimeout(timersRef.current.open)
		}
	}, [isOpen])

	// Lock body scroll when modal is visible
	const isVisible = isOpen || animationPhase !== "idle"
	useEffect(() => {
		if (isVisible) {
			document.body.style.overflow = "hidden"
		} else {
			document.body.style.overflow = ""
		}
		return () => {
			document.body.style.overflow = ""
		}
	}, [isVisible])

	useEffect(() => {
		const handleKeydown = (e) => {
			if (
				!isOpen ||
				animationPhase === "closing" ||
				animationPhase === "closing-fast"
			)
				return

			if (e.key === "Escape") {
				handleClose()
			} else if (
				e.key === "ArrowLeft" &&
				hasPrev &&
				animationPhase === "open"
			) {
				onNavigate(-1)
			} else if (
				e.key === "ArrowRight" &&
				hasNext &&
				animationPhase === "open"
			) {
				onNavigate(1)
			}
		}
		window.addEventListener("keydown", handleKeydown)
		return () => window.removeEventListener("keydown", handleKeydown)
	}, [isOpen, animationPhase, handleClose, hasPrev, hasNext, onNavigate])

	const handleBackdropClick = (e) => {
		if (e.target === modalRef.current && animationPhase === "open") {
			handleClose()
		}
	}

	if (!isOpen && animationPhase === "idle") return null

	// Calculate origin offset for the lift animation
	const centerX = layoutWidth / 2
	const centerY = typeof window !== "undefined" ? window.innerHeight / 2 : 0

	// Modal dimensions (2:3 single book proportions, matching CSS)
	// Height-first: use 92vh (max 1000px), then derive width from 2:3 ratio
	const viewportHeight = typeof window !== "undefined" ? window.innerHeight : 700
	const modalHeight = Math.min(viewportHeight * 0.92, 1000)
	const modalWidth = modalHeight * (2 / 3)

	// Card dimensions
	const cardWidth = originPosition?.width ?? 200
	const cardCoverHeight = originPosition?.coverHeight ?? 300
	const cardCenterX = originPosition?.x ?? centerX
	const cardCenterY = originPosition?.y ?? centerY

	// Scale so the book matches the card width
	const originScale = originPosition
		? Math.min(cardWidth / modalWidth, 0.85)
		: 0.4

	// Book is centered, cover is full width
	const offsetX = cardCenterX - centerX

	// Adjust Y to account for height difference when scaled
	const modalHeightAtScale = modalHeight * originScale
	const heightDiff = modalHeightAtScale - cardCoverHeight
	const offsetY = cardCenterY - centerY + heightDiff / 2

	// Use displayedBook for content (delayed during transition)
	const currentBook = displayedBook || book
	const hasCover = currentBook?.cover && !imageError

	const hasOrigin = !!originPosition || foundFallbackOrigin

	return (
		<div
			ref={modalRef}
			className={`book-modal book-modal--${animationPhase}${
				isTransitioning ? " book-modal--transitioning" : ""
			}${!hasOrigin ? " book-modal--no-origin" : ""}`}
			onClick={handleBackdropClick}
			role="dialog"
			aria-modal="true"
			aria-labelledby="modal-title"
			style={{
				"--origin-x": `${offsetX}px`,
				"--origin-y": `${offsetY}px`,
				"--origin-scale": originScale,
			}}
		>
			<button
				className="book-modal__close-btn"
				onClick={handleClose}
				aria-label="Close book"
				type="button"
			>
				<X size={18} strokeWidth={2.2} />
			</button>

			{/* Navigation arrows outside the book */}
			{hasPrev && (
				<button
					className="book-modal__nav-btn book-modal__nav-btn--prev"
					onClick={() => onNavigate(-1)}
					aria-label="Previous book"
				>
					←
				</button>
			)}
			{hasNext && (
				<button
					className="book-modal__nav-btn book-modal__nav-btn--next"
					onClick={() => onNavigate(1)}
					aria-label="Next book"
				>
					→
				</button>
			)}

			<div
				className="book-modal__book"
				style={{ "--book-color": currentBook.color }}
			>
				{/* Front cover (flips open) */}
				<div className="book-modal__cover">
					<div className="book-modal__cover-front">
						{hasCover ? (
							<img
								src={currentBook.cover}
								alt={currentBook.title}
								onError={() => setImageError(true)}
							/>
						) : (
							<div className="book-modal__cover-placeholder">
								<span className="book-modal__cover-title">
									{currentBook.title}
								</span>
								<span className="book-modal__cover-author">
									{currentBook.author}
								</span>
							</div>
						)}
					</div>
					<div className="book-modal__cover-back" />
				</div>

				{/* Book pages / content */}
				<div className="book-modal__pages">

					<div className="book-modal__content">
						<header className="book-modal__header">
							<span className="book-modal__category">
								{currentBook.category}
							</span>
							<h2 id="modal-title" className="book-modal__title">
								{currentBook.title}
							</h2>
							<p className="book-modal__author">by {currentBook.author}</p>
							<span className="book-modal__year">
								{currentBook.date
									? formatDate(currentBook.date)
									: currentBook.year}
							</span>
							{(currentBook.goodreadsLink ||
								currentBook.amazonLink ||
								currentBook.link) && (
								<div className="book-modal__links">
									{currentBook.link && (
										<a
											href={currentBook.link}
											target="_blank"
											rel="noopener noreferrer"
											className="book-modal__link"
										>
											View Book →
										</a>
									)}
									{currentBook.goodreadsLink && (
										<a
											href={currentBook.goodreadsLink}
											target="_blank"
											rel="noopener noreferrer"
											className="book-modal__link"
										>
											View on Goodreads →
										</a>
									)}
									{currentBook.amazonLink && (
										<a
											href={currentBook.amazonLink}
											target="_blank"
											rel="noopener noreferrer"
											className="book-modal__link"
										>
											View on Amazon →
										</a>
									)}
								</div>
							)}
						</header>

						{currentBook.notes && (
							<section className="book-modal__section">
								<h3>Notes</h3>
								<p>{currentBook.notes}</p>
							</section>
						)}

						{currentBook.summary && (
							<section className="book-modal__section">
								<h3>Summary</h3>
								<p>{currentBook.summary}</p>
							</section>
						)}

						{currentBook.quotes && currentBook.quotes.length > 0 && (
							<section className="book-modal__section">
								<h3>Quotes</h3>
								<ul className="book-modal__quotes">
									{currentBook.quotes.map((quote, index) => (
										<li key={index} className="book-modal__quote">
											<blockquote>“{quote}”</blockquote>
										</li>
									))}
								</ul>
							</section>
						)}
					</div>
				</div>
			</div>
		</div>
	)
}
