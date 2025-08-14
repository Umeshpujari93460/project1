odoo.define('hr_xploria.user_notification', function(require) {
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

var UserNotification = Widget.extend({
    template: 'UserNotificationTemplate',
    events: {
        'click .o_NotificationMenu_toggler': 'click_o_NotificationMenu_toggler',
		'click .o_UserNotification_data': 'click_o_UserNotification_data',
//        'click .click_create_new_message': 'click_click_create_new_message',
    },
    sequence: 1,
    init: function () {
        this._super.apply(this, arguments);
		this.form_action_id = false;
        this.timerID = false;
    },

	start: function(){
        var self = this;
		rpc.query({
            model: 'user.notifications',
            method: 'get_notifications_count',
            args: [],
        }).then(function(result) {
	            if (result == 0){
	                $('.sonarDanger').hide();
	            }
	            else{
	                $('.sonarDanger').show();
	                $('.o_UserNotification_counter').text(result);
	            }
		});
        if(self.timerID){
            clearInterval(self.timerID);
            self.timerID = false;
        }
        self.timerID = setInterval(function() {
            self.start();
        }, 60 * 1000);
	},
	
	click_o_UserNotification_data: function(event){
		var self =this;
		$.ajax({
		      type: 'POST',
		      url: "/update_user_notification_data",
		      data: JSON.stringify({data_id:$(event.currentTarget).attr('res_id')}),
		      beforeSend: function(xhr){xhr.setRequestHeader('Content-Type', 'application/json');},
	          dataType: "json",
		      success: function(data) { 
		    	  framework.unblockUI();
                  $('.o_UserNotification_counter').text(data['result']['count']);
                  $(event.currentTarget).parent('li').remove();
		      },
		      error:function(data)
		      {
		    	  framework.unblockUI();
		    	  console.log("error",data);	
		      }
		});
        if($(event.currentTarget).attr('notification_type') == 'email_bounce'){
			rpc.query({
	            model: 'user.notifications',
	            method: 'get_bounce_data',
	            args: [$(event.currentTarget).attr('res_id')],
	        }).then(function(result) {
				if(result &&result != undefined){
					$('#modalUserNotificationBounceTemplate').remove();
			        $('body').append(QWeb.render('UserNotificationBounceTemplate', {'result': result}));
			        $('#modalUserNotificationBounceTemplate').modal('show');
				}
	        })
        }
		self.$el.find('.o_UserNotification_dropdownMenu').toggleClass('show');
	},
    
    click_click_create_new_message: function(event){
        var self = this;
        if (sessionStorage.getItem('employee_profile_id') === null) {
            var employee_profile_session = false;
        } else {
            var employee_profile_session = JSON.parse(sessionStorage.getItem('employee_profile_id'))['id'];
        }
        if(employee_profile_session != false){
            self.do_action({
                    type: 'ir.actions.client',
                    tag: "send.email.template",
                    name: 'Send Email',
                    target: 'new',
                    email_to: '',
                    employeeId: employee_profile_session,
                    recordType: 'employee'
            }).then(function(res){
                $(".o_technical_modal.show").addClass("send_email_modal");  
                $(".send_email_modal").find(".modal-dialog").attr('style','max-width:70% !important')
            });
        }
    },

    click_o_NotificationMenu_toggler: function(event){
		var self = this;
		if(! self.$el.find('.o_UserNotification_dropdownMenu').hasClass("show")){
			rpc.query({
	            model: 'user.notifications',
	            method: 'get_notifications_data',
	            args: [],
	        }).then(function(result) {
				if(result.length > 0){
					self.$el.find('.o_UserNotification_dropdownMenu').empty().append(QWeb.render('UserNotificationTemplate.li', {result: result }));
					self.$el.find('.o_UserNotification_dropdownMenu').toggleClass('show');
				}
				else{
                    self.$el.find('.o_UserNotification_dropdownMenu').empty().append(`<div class="scroller" data-height="300px">
	                    <ul class="list-notifications o_UserNotification_dropdownMenu">
	                        <li class="">
	                            <a href="javascript:;"><span class="noti-subject">No Data Available</span></a>
	                        </li>
	                    </ul>
	                </div>`);
					self.$el.find('.o_UserNotification_dropdownMenu').toggleClass('show');
				}
			});
		}
		else{
			self.$el.find('.o_UserNotification_dropdownMenu').toggleClass('show');
			self.start();
		}
	},
	
	destroy: function(){
		var self = this;
		self.$el.find('.o_UserNotification_dropdownMenu').toggleClass('show');
		rpc.query({
            model: 'user.notifications',
            method: 'get_notifications_count',
            args: [],
        }).then(function(result) {
			self.$el.find('.o_UserNotification_counter').text(result);
		});
        clearInterval(self.timerID);
		this._super.apply(this, arguments);
	},

});

if(session.is_admin == true){
	SystrayMenu.Items.push(UserNotification);
}

return UserNotification;

});
