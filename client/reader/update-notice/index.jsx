import { Gridicon } from '@automattic/components';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import PropTypes from 'prop-types';
import { useSelector } from 'react-redux';
import DocumentHead from 'calypso/components/data/document-head';
import { getDocumentHeadCappedUnreadCount } from 'calypso/state/document-head/selectors/get-document-head-capped-unread-count';
import './style.scss';

function UpdateNotice( { count = 0, onClick } ) {
	const translate = useTranslate();
	const cappedUnreadCount = useSelector( getDocumentHeadCappedUnreadCount );
	const isActive = count > 0;
	const counterClasses = clsx( 'reader-update-notice', { 'is-active': isActive } );

	return (
		<div className="reader-update-notice__wrapper">
			<DocumentHead unreadCount={ count } />
			<button
				className={ counterClasses }
				aria-hidden={ ! isActive }
				tabIndex={ isActive ? undefined : -1 }
				onClick={ ( event ) => {
					event.preventDefault();
					onClick?.();
				} }
			>
				<Gridicon icon="arrow-up" size={ 18 } />
				{ translate( '%s new post', '%s new posts', {
					args: [ cappedUnreadCount ],
					count,
					comment: '%s is the number of new posts. For example: "1" or "40+"',
				} ) }
			</button>
		</div>
	);
}

UpdateNotice.propTypes = {
	count: PropTypes.number,
	onClick: PropTypes.func,
};

export default UpdateNotice;
