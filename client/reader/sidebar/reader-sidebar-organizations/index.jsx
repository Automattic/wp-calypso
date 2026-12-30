import { Component } from 'react';
import ReaderSidebarOrganizationsList from './list';

export class ReaderSidebarOrganizations extends Component {
	renderItems() {
		const { organizations, path } = this.props;
		return organizations.map( ( organization ) => (
			<li key={ organization.id }>
				<ReaderSidebarOrganizationsList
					key={ organization.id }
					path={ path }
					organization={ organization }
				/>
			</li>
		) );
	}

	render() {
		const { organizations } = this.props;

		if ( ! organizations ) {
			return null;
		}

		return this.renderItems();
	}
}

export default ReaderSidebarOrganizations;
