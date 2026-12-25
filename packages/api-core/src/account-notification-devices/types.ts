export interface UserNotificationDevice {
	device_id: string;
	device_model: string;
	device_name: string;
	device_type: string;
}

export interface NotificationsDevice {
	device_name: string;
	device_token: PushSubscription;
	device_family: string;
}

export interface NotificationsDeviceResponse {
	ID: string;
	// TODO: Add more fields as needed
}
