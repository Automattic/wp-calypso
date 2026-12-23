import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import {
	Button,
	CheckboxControl,
	ExternalLink,
	TextareaControl,
	TextControl,
} from '@wordpress/components';
import { sprintf } from '@wordpress/i18n';
import { globe, Icon, published } from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useId, useRef, useState } from 'react';
import { useOdieAssistantContext } from '../../../context';
import { useSubmitForumTopic } from '../../../data/use-submit-forum-topic';
import { findPersonalInfo } from '../../../utils/find-personal-info';
import { FORUM_DRAFT_MOCK_SITE_URL } from '../../../utils/forum-draft-mock';
import type { ForumDraft as ForumDraftType } from '../../../types';
import './style.scss';

const focusMessageBox = () =>
	document
		.querySelector< HTMLTextAreaElement >( '.odie-chat-message-input-container textarea' )
		?.focus();

export const ForumDraft = ( {
	draft,
	isMock = false,
}: {
	draft: ForumDraftType;
	isMock?: boolean;
} ) => {
	const { __ } = useI18n();
	const locale = useLocale();
	const headingId = useId();
	const headingRef = useRef< HTMLHeadingElement >( null );
	const { selectedSiteId, selectedSiteURL, trackEvent } = useOdieAssistantContext();
	const siteUrl = selectedSiteURL || ( isMock ? FORUM_DRAFT_MOCK_SITE_URL : null );

	const [ title, setTitle ] = useState( draft.title );
	const [ content, setContent ] = useState( draft.content );
	const [ includeSite, setIncludeSite ] = useState( false );
	const [ isCollapsed, setIsCollapsed ] = useState( false );
	const { mutate, data: topic, isPending, isError } = useSubmitForumTopic( isMock );

	const personalInfo = findPersonalInfo( `${ title }\n${ content }` );
	const canPost = !! title.trim() && !! content.trim();

	const track = ( event: string, properties?: Record< string, unknown > ) => {
		if ( ! isMock ) {
			trackEvent( event, properties );
		}
	};

	const isPosted = !! topic;
	const shouldFocusHeadingRef = useRef( false );
	useEffect( () => {
		// The control that had the focus is gone once the card changes.
		if ( shouldFocusHeadingRef.current ) {
			shouldFocusHeadingRef.current = false;
			headingRef.current?.focus();
		}
	}, [ isPosted, isCollapsed ] );

	const removePersonalInfo = ( value: string ) => {
		const placeholder = __( '[removed]', __i18n_text_domain__ );
		setTitle( title.split( value ).join( placeholder ) );
		setContent( content.split( value ).join( placeholder ) );
		headingRef.current?.focus();
	};

	const post = ( event: React.FormEvent ) => {
		event.preventDefault();
		if ( ! canPost || isPending ) {
			return;
		}

		mutate(
			{
				subject: title.trim(),
				message: content.trim(),
				locale,
				site: includeSite && siteUrl ? { id: selectedSiteId, url: siteUrl } : undefined,
			},
			{
				onSuccess: () => {
					shouldFocusHeadingRef.current = true;
					track( 'forum_draft_posted', {
						is_edited: title !== draft.title || content !== draft.content,
						is_site_included: includeSite,
					} );
				},
				onError: () => track( 'forum_draft_post_failed' ),
			}
		);
	};

	if ( topic ) {
		return (
			<section className="odie-forum-draft is-posted" aria-labelledby={ headingId }>
				<Icon icon={ published } className="odie-forum-draft__posted-icon" />
				<div>
					<h3
						id={ headingId }
						ref={ headingRef }
						tabIndex={ -1 }
						className="odie-forum-draft__heading"
					>
						{ __( 'Your question is on the forum', __i18n_text_domain__ ) }
					</h3>
					<p className="odie-forum-draft__posted-title">{ title.trim() }</p>
					<ExternalLink href={ localizeUrl( topic.topic_URL ) }>
						{ __( 'View your post', __i18n_text_domain__ ) }
					</ExternalLink>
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
						setIsCollapsed( false );
					} }
				>
					{ __( 'Review draft', __i18n_text_domain__ ) }
				</Button>
			</section>
		);
	}

	return (
		<form className="odie-forum-draft" aria-labelledby={ headingId } onSubmit={ post }>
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
				onChange={ setTitle }
				disabled={ isPending }
				required
			/>
			<TextareaControl
				label={ __( 'Question', __i18n_text_domain__ ) }
				value={ content }
				onChange={ setContent }
				disabled={ isPending }
				rows={ 5 }
				required
			/>
			{ siteUrl && (
				<CheckboxControl
					label={ __( 'Include my site address', __i18n_text_domain__ ) }
					help={
						includeSite
							? sprintf(
									/* translators: %s is a site address, such as example.wordpress.com. */
									__( 'Your post will show %s.', __i18n_text_domain__ ),
									siteUrl.replace( /^https?:\/\//, '' ).replace( /\/$/, '' )
								)
							: undefined
					}
					checked={ includeSite }
					onChange={ setIncludeSite }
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
			{ isError && (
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
						track( 'forum_draft_dismissed' );
						setIsCollapsed( true );
						focusMessageBox();
					} }
				>
					{ __( 'Keep chatting', __i18n_text_domain__ ) }
				</Button>
			</div>
		</form>
	);
};
