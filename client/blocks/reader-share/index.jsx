import { Button } from '@automattic/components';
import clsx from 'clsx';
import { localize, translate } from 'i18n-calypso';
import { createRef, Component } from 'react';
import { connect } from 'react-redux';
import ReaderCommentRepostIcon from 'calypso/reader/components/icons/comment-repost';
import ReaderRepostIcon from 'calypso/reader/components/icons/repost';
import ReaderShareIcon from 'calypso/reader/components/icons/share-icon';
import { usePrefetchShareInviteSettings } from 'calypso/reader/data/share-codes';
import * as stats from 'calypso/reader/stats';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import getPrimarySiteId from 'calypso/state/selectors/get-primary-site-id';
import ReaderReblogSelection from './reblog';
import ReaderSocialShareSelection from './social';

import './style.scss';

// Global event system used to close Reader share/reblog popovers from any component.
const createShareMenuEvent = () => {
	const subscribers = new Set();
	return {
		subscribe: ( callback ) => subscribers.add( callback ),
		unsubscribe: ( callback ) => subscribers.delete( callback ),
		trigger: () => subscribers.forEach( ( callback ) => callback() ),
	};
};
export const READER_SHARE_MENU_CLOSE = createShareMenuEvent();

class ReaderShare extends Component {
	static defaultProps = {
		position: 'bottom',
		iconSize: 20,
	};

	state = {
		showingMenu: false,
	};

	constructor( props ) {
		super( props );
		this.mounted = false;
		this.shareButton = createRef();
	}

	componentDidMount() {
		this.mounted = true;
		READER_SHARE_MENU_CLOSE.subscribe( this.closeMenu );
	}

	componentWillUnmount() {
		if ( this.closeHandle ) {
			clearTimeout( this.closeHandle );
			this.closeHandle = null;
		}
		this.mounted = false;
		READER_SHARE_MENU_CLOSE.unsubscribe( this.closeMenu );
	}

	deferMenuChange = ( showing ) => {
		if ( this.closeHandle ) {
			clearTimeout( this.closeHandle );
		}

		this.closeHandle = setTimeout( () => {
			this.closeHandle = null;
			this.setState( { showingMenu: showing } );
		}, 0 );
	};

	toggle = () => {
		if ( ! this.state.showingMenu ) {
			// Determine if we want to use reblog or share for stat/tracks names.
			// If reblogging a comment, add comment to the reblog stat/tracks names.
			const actionName = this.props.isReblogSelection
				? `open_reader_${ this.props.comment ? 'comment_' : '' }reblog`
				: 'open_share';
			const eventName = this.props.isReblogSelection
				? `Opened Reader ${ this.props.comment ? 'Comment ' : '' }Reblog`
				: 'Opened Share';
			const trackName = this.props.isReblogSelection
				? `calypso_reader_${ this.props.comment ? 'comment_' : '' }reblog_opened`
				: 'calypso_reader_share_opened';
			stats.recordAction( actionName );
			stats.recordGaEvent( eventName );
			this.props.recordReaderTracksEvent(
				trackName,
				{
					has_sites: this.props.hasSites,
				},
				{ post: this.props.post }
			);
		}
		this.deferMenuChange( ! this.state.showingMenu );
	};

	prefetchShareSettings = () => {
		if ( ! this.props.isReblogSelection ) {
			this.props.prefetchShareInviteSettings();
		}
	};

	closeMenu = () => {
		// have to defer this to let the mouseup / click escape.
		// If we don't defer and remove the DOM node on this turn of the event loop,
		// Chrome (at least) will not fire the click
		if ( this.mounted ) {
			this.deferMenuChange( false );
		}
	};

	render() {
		const showReblogLabel = this.props.isReblogSelection && this.props.showReblogLabel;
		const buttonClasses = clsx( {
			'reader-share__button': true,
			'ignore-click': true,
			'is-active': this.state.showingMenu,
			tooltip: ! showReblogLabel,
		} );

		const buttonLabel = this.props.isReblogSelection
			? translate( 'Repost with your thoughts' )
			: translate( 'Share' );

		const popoverProps = {
			key: 'menu',
			context: this.shareButton.current,
			isVisible: this.state.showingMenu,
			position: this.props.position,
			className: 'popover reader-share__popover',
		};

		// The event.preventDefault() is needed to prevent the
		// full post opening when a share method is selected in the popover
		return (
			<>
				<Button
					borderless
					className={ buttonClasses }
					compact={ this.props.iconSize === 18 }
					key="button"
					onClick={ ( event ) => {
						event.preventDefault();
						this.toggle();
					} }
					onPointerEnter={ this.prefetchShareSettings }
					onFocus={ this.prefetchShareSettings }
					ref={ this.shareButton }
					aria-label={ buttonLabel }
					data-tooltip={ showReblogLabel ? undefined : buttonLabel }
				>
					{ ! this.props.isReblogSelection &&
						ReaderShareIcon( {
							iconSize: this.props.iconSize,
							viewBox: '-1 -1 24 24',
						} ) }
					{ this.props.isReblogSelection &&
						! showReblogLabel &&
						ReaderRepostIcon( {
							iconSize: this.props.iconSize,
							viewBox: '0 0 20 20',
						} ) }
					{ showReblogLabel && (
						<>
							<ReaderCommentRepostIcon iconSize={ this.props.iconSize } />
							<span className="reader-share__label">
								{ translate( 'Repost', { context: 'verb' } ) }
							</span>
						</>
					) }
				</Button>
				{ this.state.showingMenu &&
					( ! this.props.isReblogSelection ? (
						<ReaderSocialShareSelection
							post={ this.props.post }
							popoverProps={ popoverProps }
							closeMenu={ this.closeMenu }
						/>
					) : (
						<ReaderReblogSelection
							post={ this.props.post }
							comment={ this.props.comment }
							popoverProps={ popoverProps }
							closeMenu={ this.closeMenu }
						/>
					) ) }
			</>
		);
	}
}

const ReaderShareWithPrefetch = ( props ) => (
	<ReaderShare { ...props } prefetchShareInviteSettings={ usePrefetchShareInviteSettings() } />
);

const mapStateToProps = ( state ) => {
	return {
		hasSites: !! getPrimarySiteId( state ),
	};
};

const mapDispatchToProps = { recordReaderTracksEvent };

export default connect(
	mapStateToProps,
	mapDispatchToProps
)( localize( ReaderShareWithPrefetch ) );
