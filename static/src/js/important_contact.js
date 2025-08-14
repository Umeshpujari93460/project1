odoo.define('hr_xploria.important_contact', function(require) {
"use strict";

/*var config = require('web.config');*/
var core = require('web.core');
var session = require('web.session');
var SystrayMenu = require('web.SystrayMenu');
var Widget = require('web.Widget');
var rpc = require('web.rpc');
var QWeb = core.qweb;
var framework = require('web.framework');
//var _t = core._t;

var ImportantContactsNotification = Widget.extend({
	template: 'ImportantContactTemplate',
    events: {
		
    },
    sequence: 1,
    init: function () {
        this._super.apply(this, arguments);
		this.form_action_id = false;
        this.timerID = false;
    },
    
    start: function(){
        var self = this;
    },
    
});	

if(session.is_admin == false){
	SystrayMenu.Items.push(ImportantContactsNotification);
}
return ImportantContactsNotification;
	
});