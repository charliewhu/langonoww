Feature: Sync reading data across browsers and offline edits
	As a Reader
	I want my reading data synced to the server
	So that I can move to a fresh browser and reconcile offline edits

	Scenario: Reading data reaches a fresh browser and an offline edit reconciles after reconnecting
		Given the application is loaded
		When I add content 'synced' 'hola amigo'
		And I click the link 'synced'
		And I click the word 'hola'
		Then the sync status is 'Synced'
		When I open a fresh browser as the same Reader
		Then the fresh browser shows 'synced'
		And the fresh browser shows 1 known Words
		When I am offline
		And I add content 'offline-edit' 'buenos dias'
		Then 'offline-edit' appears in the list
		And the sync status is 'Offline (saved locally)'
		When I am online
		Then the sync status is 'Synced'
		When I reload the fresh browser
		Then the sync status in the fresh browser is 'Synced'
		And the fresh browser shows 'offline-edit'
		And the fresh browser shows 'synced'
