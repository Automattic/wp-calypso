import { describe, expect, it } from 'vitest';
import { getForumDraft } from '../get-forum-draft';
import type { Context, Message } from '../../types';

const form = { show_form: true, title: 'Homepage', content: 'How do I get it back?' };

const getMessage = ( context: Partial< Context >, role: Message[ 'role' ] = 'bot' ): Message => ( {
	content: 'Ask in the forums.',
	role,
	type: 'message',
	context: { site_id: null, ...context },
} );

describe( 'getForumDraft', () => {
	it( 'returns the draft of a reply that sends the user to the forums', () => {
		expect(
			getForumDraft(
				getMessage( { flags: { show_forum_topic_form: true }, forum_topic_form: form } )
			)
		).toEqual( { title: 'Homepage', content: 'How do I get it back?' } );
	} );

	it( "keeps the draft's language", () => {
		expect(
			getForumDraft(
				getMessage( {
					flags: { show_forum_topic_form: true },
					forum_topic_form: { ...form, locale: 'es' },
				} )
			)?.locale
		).toBe( 'es' );
	} );

	it.each( [
		[ 'no form', { flags: { show_forum_topic_form: true }, forum_topic_form: null } ],
		[ 'no flag', { flags: {}, forum_topic_form: form } ],
		[
			'a form that should not show',
			{
				flags: { show_forum_topic_form: true },
				forum_topic_form: { show_form: false, title: '', content: '' },
			},
		],
		[
			'a form without text',
			{ flags: { show_forum_topic_form: true }, forum_topic_form: { show_form: true } },
		],
	] )( 'returns nothing for %s', ( _, context ) => {
		expect( getForumDraft( getMessage( context ) ) ).toBeUndefined();
	} );

	it( "ignores the user's own messages", () => {
		expect(
			getForumDraft(
				getMessage( { flags: { show_forum_topic_form: true }, forum_topic_form: form }, 'user' )
			)
		).toBeUndefined();
	} );
} );
