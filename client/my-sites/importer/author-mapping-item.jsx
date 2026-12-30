import { Gridicon } from '@automattic/components';
import { createHigherOrderComponent } from '@wordpress/compose';
import { localize } from 'i18n-calypso';
import { PureComponent } from 'react';
import AuthorSelector from 'calypso/blocks/author-selector';
import User from 'calypso/components/user';
import useUsersQuery from 'calypso/data/users/use-users-query';
import { decodeEntities } from 'calypso/lib/formatting';
import './author-mapping-item.scss';

class ImporterAuthorMapping extends PureComponent {
	static displayName = 'ImporterAuthorMapping';

	componentDidMount() {
		this.setAuthor();
	}

	componentDidUpdate( prevProps ) {
		if (
			prevProps.hasSingleAuthor !== this.props.hasSingleAuthor ||
			( ! prevProps.users.length && this.props.users.length )
		) {
			this.setAuthor();
		}
	}

	setAuthor = () => {
		const { hasSingleAuthor, onSelect: selectAuthor, users } = this.props;
		if ( hasSingleAuthor && users.length ) {
			/**
			 * Using `defer` here is a leftover from using Flux store in the past.
			 *
			 * It's not ideal and should be refactored in the future to read
			 * the state, instead of automating the UI in this way.
			 *
			 * This effort is quite big as it requires refactoring a few things on more fundamental
			 * level in the imports section.
			 *
			 * TODO: Refactor this to not automate the UI but use proper state
			 * TODO: A better way might be to handle this call in the backend and leave the UI out of the decision
			 */
			setTimeout( () => selectAuthor( users[ 0 ] ), 0 );
		}
	};

	render() {
		const {
			hasSingleAuthor,
			siteId,
			onSelect,
			sourceAuthor: {
				icon,
				name,
				mappedTo: selectedAuthor = { name: /* Don't translate yet */ 'Choose an author…' },
			},
			users,
		} = this.props;

		return (
			<div className="importer__author-mapping">
				<span className="importer__source-author">
					{ icon ? (
						<img
							className="importer__icon"
							alt={ name }
							title={ name }
							src={ icon }
							width="26"
							height="26"
						/>
					) : (
						''
					) }
					<span>{ decodeEntities( name ) }</span>
				</span>
				<Gridicon className="importer__mapping-relation" icon="arrow-right" />
				{ ! hasSingleAuthor ? (
					<AuthorSelector siteId={ siteId } onSelect={ onSelect }>
						<User user={ selectedAuthor } />
					</AuthorSelector>
				) : (
					<User user={ users[ 0 ] } />
				) }
			</div>
		);
	}
}

const withUsers = createHigherOrderComponent( ( Component ) => {
	const WithUsers = ( props ) => {
		const { siteId } = props;
		const { data } = useUsersQuery( siteId, {
			authors_only: 1,
		} );

		const users = data?.users ?? [];

		return <Component users={ users } { ...props } />;
	};
	return WithUsers;
}, 'withUsers' );

export default localize( withUsers( ImporterAuthorMapping ) );
