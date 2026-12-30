import { useLocale } from '@automattic/i18n-utils';
import {
	Button,
	CheckboxControl,
	ExternalLink,
	TextareaControl,
	TextControl,
} from '@wordpress/components';
import { sprintf } from '@wordpress/i18n';
import { globe, Icon, pending, published } from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import clsx from 'clsx';
import { useEffect, useId, useRef } from 'react';
import { useOdieAssistantContext } from '../../../context';
import { useSubmitForumTopic } from '../../../data/use-submit-forum-topic';
import { useForumDraftState } from '../../../hooks/use-forum-draft-state';
import { findPersonalInfo } from '../../../utils/find-personal-info';
import type { ForumDraft as ForumDraftType } from '../../../types';
import './style.scss';

const focusMessageBox = () =>
	document
		.querySelector< HTMLTextAreaElement >( '.odie-chat-message-input-container textarea' )
		?.focus();

export const ForumDraft = ( {
	draft,
	messageId,
}: {
	draft: ForumDraftType;
	messageId?: string | number;
} ) => {
	const { __ } = useI18n();
	const userLocale = useLocale();
	const headingId = useId();
	const formRef = useRef< HTMLFormElement >( null );
	const headingRef = useRef< HTMLHeadingElement >( null );
	const { selectedSiteId, selectedSiteURL, trackEvent } = useOdieAssistantContext();
	const [
		{ title, content, site, isSitePublic, isCollapsed, status, topicUrl, isAwaitingApproval },
		updateState,
		applySavedState,
	] = useForumDraftState( draft, messageId );

	const isPending = status === 'posting';
	const isPosted = status === 'posted';
	const personalInfo = findPersonalInfo( title, content );
	const siteAddress = ( site?.url ?? '' ).replace( /^https?:\/\//, '' ).replace( /\/$/, '' );
	const canPost = !! title.trim() && !! content.trim();

	useEffect( () => {
		if ( ! site && selectedSiteURL ) {
			updateState( { site: { id: selectedSiteId, url: selectedSiteURL } } );
		}
	}, [ site, selectedSiteId, selectedSiteURL, updateState ] );

	const shouldFocusHeadingRef = useRef( false );
	useEffect( () => {
		// The control that had the focus is gone once the card changes.
		if ( shouldFocusHeadingRef.current ) {
			shouldFocusHeadingRef.current = false;
			headingRef.current?.focus();
		}
	}, [ isPosted, isCollapsed ] );

	const { mutate } = useSubmitForumTopic( {
		onSuccess: ( { topic_URL, is_pending } ) => {
			// The user may be writing in the chat by now.
			shouldFocusHeadingRef.current = !! formRef.current?.contains( document.activeElement );
			updateState( {
				status: 'posted',
				topicUrl: topic_URL,
				isAwaitingApproval: !! is_pending,
			} );
			trackEvent( 'forum_draft_posted', {
				is_edited: title !== draft.title || content !== draft.content,
				is_site_included: !! site && isSitePublic,
			} );
		},
		onError: () => {
			updateState( { status: 'failed' } );
			trackEvent( 'forum_draft_post_failed' );
		},
	} );

	const removePersonalInfo = ( value: string ) => {
		const placeholder = __( '[removed]', __i18n_text_domain__ );
		updateState( {
			title: title.split( value ).join( placeholder ),
			content: content.split( value ).join( placeholder ),
		} );
		headingRef.current?.focus();
	};

	const post = ( event: React.FormEvent ) => {
		event.preventDefault();
		if ( ! canPost || isPending ) {
			return;
		}

		// Another tab may have posted it.
		if ( applySavedState() ) {
			shouldFocusHeadingRef.current = true;
			return;
		}

		updateState( { status: 'posting' } );
		mutate( {
			subject: title.trim(),
			message: content.trim(),
			locale: draft.locale ?? userLocale,
			site,
			isSitePublic: !! site && isSitePublic,
			// Other IDs are made up in the browser, and change when the chat loads again.
			aiMessageId: typeof messageId === 'number' ? messageId : undefined,
		} );
	};

	if ( isPosted ) {
		return (
			<section
				className={ clsx( 'odie-forum-draft is-posted', {
					'is-awaiting-approval': isAwaitingApproval,
				} ) }
				aria-labelledby={ headingId }
			>
				<Icon
					icon={ isAwaitingApproval ? pending : published }
					className="odie-forum-draft__posted-icon"
				/>
				<div>
					<h3
						id={ headingId }
						ref={ headingRef }
						tabIndex={ -1 }
						className="odie-forum-draft__heading"
					>
						{ isAwaitingApproval
							? __( 'Your question is waiting for approval', __i18n_text_domain__ )
							: __( 'Your question is on the forum', __i18n_text_domain__ ) }
					</h3>
					<p className="odie-forum-draft__posted-title">{ title.trim() }</p>
					{ isAwaitingApproval && (
						<p className="odie-forum-draft__posted-note">
							{ __( 'A moderator needs to review it first.', __i18n_text_domain__ ) }
						</p>
					) }
					{ topicUrl && ! isAwaitingApproval && (
						<ExternalLink href={ topicUrl }>
							{ __( 'View your post', __i18n_text_domain__ ) }
						</ExternalLink>
					) }
				</div>
			</section>
		);
	}

	if ( isCollapsed ) {
		return (
			<section className="odie-forum-draft is-collapsed" aria-labelledby={ headingId }>
				<div className="odie-forum-draft__collapsed-text">
					<h3 id={ headingId } className="odie-forum-draft__collapsed-heading">
						{ __( 'Forum question not posted', __i18n_text_domain__ ) }
					</h3>
					<p className="odie-forum-draft__collapsed-title">{ title }</p>
				</div>
				<Button
					variant="secondary"
					size="compact"
					onClick={ () => {
						shouldFocusHeadingRef.current = true;
						updateState( { isCollapsed: false } );
					} }
				>
					{ __( 'Review draft', __i18n_text_domain__ ) }
				</Button>
			</section>
		);
	}

	return (
		<form
			className="odie-forum-draft"
			aria-labelledby={ headingId }
			onSubmit={ post }
			ref={ formRef }
		>
			<span className="odie-forum-draft__badge">
				{ __( 'AI-generated draft', __i18n_text_domain__ ) }
			</span>
			<h3 id={ headingId } ref={ headingRef } tabIndex={ -1 } className="odie-forum-draft__heading">
				{ __( 'Review your forum question', __i18n_text_domain__ ) }
			</h3>
			<TextControl
				__next40pxDefaultSize
				label={ __( 'Title', __i18n_text_domain__ ) }
				value={ title }
				onChange={ ( value ) => updateState( { title: value } ) }
				// Enter would post the question before the user reviews the rest.
				onKeyDown={ ( event ) => event.key === 'Enter' && event.preventDefault() }
				disabled={ isPending }
				required
			/>
			<TextareaControl
				label={ __( 'Question', __i18n_text_domain__ ) }
				value={ content }
				onChange={ ( value ) => updateState( { content: value } ) }
				disabled={ isPending }
				rows={ 5 }
				required
			/>
			{ site && (
				<CheckboxControl
					label={ __( 'Include my site address', __i18n_text_domain__ ) }
					help={
						isSitePublic
							? sprintf(
									/* translators: %s is a site address, such as example.wordpress.com. */
									__( 'Only logged-in users will see %s in your post.', __i18n_text_domain__ ),
									siteAddress
								)
							: sprintf(
									/* translators: %s is a site address, such as example.wordpress.com. */
									__(
										'Your post won’t show %s, but forum moderators and staff can still see it.',
										__i18n_text_domain__
									),
									siteAddress
								)
					}
					checked={ isSitePublic }
					onChange={ ( isChecked ) => updateState( { isSitePublic: isChecked } ) }
					disabled={ isPending }
				/>
			) }
			<div className="odie-forum-draft__privacy">
				<Icon icon={ globe } className="odie-forum-draft__privacy-icon" />
				<div>
					<strong>{ __( 'Check for personal information', __i18n_text_domain__ ) }</strong>
					<p>
						{ __(
							'Anyone can read your post and see your username. Review the title and question, and remove private details such as email addresses or phone numbers.',
							__i18n_text_domain__
						) }
					</p>
					<div role="status">
						{ personalInfo.length > 0 && (
							<ul className="odie-forum-draft__findings">
								{ personalInfo.map( ( { type, value } ) => (
									<li key={ `${ type }-${ value }` }>
										<span>
											{ type === 'email'
												? __( 'Email address:', __i18n_text_domain__ )
												: __( 'Possible phone number:', __i18n_text_domain__ ) }{ ' ' }
											<strong>{ value }</strong>
										</span>
										<Button
											variant="link"
											disabled={ isPending }
											onClick={ () => removePersonalInfo( value ) }
											aria-label={ sprintf(
												/* translators: %s is an email address or a phone number. */
												__( 'Remove %s', __i18n_text_domain__ ),
												value
											) }
										>
											{ __( 'Remove', __i18n_text_domain__ ) }
										</Button>
									</li>
								) ) }
							</ul>
						) }
					</div>
				</div>
			</div>
			{ status === 'unconfirmed' && (
				<p className="odie-forum-draft__error" role="alert">
					{ __(
						'Your question may already be on the forum. Check before you post it again.',
						__i18n_text_domain__
					) }
				</p>
			) }
			{ status === 'failed' && (
				<p className="odie-forum-draft__error" role="alert">
					{ __(
						'We couldn’t post your question. Your draft is still here, so you can try again.',
						__i18n_text_domain__
					) }
				</p>
			) }
			<div className="odie-forum-draft__actions">
				<Button
					__next40pxDefaultSize
					variant="primary"
					type="submit"
					isBusy={ isPending }
					disabled={ ! canPost || isPending }
					accessibleWhenDisabled
				>
					{ isPending
						? __( 'Posting…', __i18n_text_domain__ )
						: __( 'Post to public forum', __i18n_text_domain__ ) }
				</Button>
				<Button
					__next40pxDefaultSize
					variant="tertiary"
					disabled={ isPending }
					onClick={ () => {
						trackEvent( 'forum_draft_dismissed' );
						updateState( { isCollapsed: true } );
						focusMessageBox();
					} }
				>
					{ __( 'Keep chatting', __i18n_text_domain__ ) }
				</Button>
			</div>
		</form>
	);
};
