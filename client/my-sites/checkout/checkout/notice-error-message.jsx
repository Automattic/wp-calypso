const NoticeErrorMessage = ( { message } ) => <strong>{ message }</strong>;

NoticeErrorMessage.defaultProps = {
	message: '',
};

export default NoticeErrorMessage;
