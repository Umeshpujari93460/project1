odoo.define('hr_xploria.impersonate_user', function(require) {
"use strict";

var config = require('web.config');
var core = require('web.core');
var session = require('web.session');
var SystrayMenu = require('web.SystrayMenu');
var Widget = require('web.Widget');
var rpc = require('web.rpc');
var QWeb = core.qweb;
var ajax = require('web.ajax');

var _t = core._t;

var ImpersonateUser = Widget.extend({
    template: 'Impersonate_User',
    events: {
		'click .impersonate_user_employee_icon' : 'click_impersonate_user_employee_icon',
		'click .select9': 'click_select9',
		'click .impersonate_go': 'click_impersonate_go',
		'click #go_back_to_original': 'click_go_back_to_original',
	},
    sequence: 1,
    init: function (parent,options){
        this._super(parent, options);
        self.impersonate_name ='';
        self.impersonate_uid ='';
    },
    
    start: function(){
		var self = this;
		if(self.impersonate_uid==undefined)
            self.impersonate_uid="";
        if(self.impersonate_name==undefined)
            self.impersonate_name="";
		var cookies = document.cookie.split(';'); 
        for(var i=0; i<cookies.length; ++i) {
            var cookie = cookies[i].replace(/^\s*/, '');
            if(cookie.indexOf('impersonate_person=') === 0) {                                     
                var impersonate_person = cookie.substring(name.length).split('=')[1];    
                if (impersonate_person){
                    self.impersonate_name = impersonate_person.split('//')[0];
                    self.impersonate_uid = impersonate_person.split('//')[1];
                }
                break;
            }
        }
        if (!self.impersonate_name || (self.impersonate_uid && self.impersonate_uid ==session.uid )){
            self.impersonate_name='';
            self.impersonate_uid='';
        }
        else if(self.impersonate_uid !=session.uid) {
            self.$el.find('.header_impersonate').empty().append(`<div><a class="btn dropdown-toggle stop_propagation impersonate_user_employee_icon aui-icon aui-icon-small aui-iconfont-import mr-4"  style="color:white;" href="#" role="button" id="go_back_to_original" ></a><div>`)
        }
        if (self.impersonate_name == "" && session.is_hrms_employee == true){
            self.$el.find('.header_impersonate').parent().attr("style","display:none;");
        }
	},
	
	click_select9: function(event){
        event.stopPropagation();
    },
    
    click_go_back_to_original: function(event){
        var self = this;
        var val = window.btoa(self.impersonate_name);           
        var ttl = 24*60*60*365;
        document.cookie = [
                        'impersonate_person' + '=' + '',
                        'path=/',
                       'max-age=' + ttl,
                        'expires=' + new Date(new Date().getTime() + ttl*1000).toGMTString(),
                    ].join(';');  
        var location = window.location.origin+"/authenticatetoken?uid="+val;     
        $.ajax({url: location,              
            complete: function(xhr,status){                 
                window.location='/';
            }
        })
    },
    
    click_impersonate_go: function(event){
        var self = this;
        var select_val = self.$el.find(".impersonate_user").val();
        if(!select_val)
            return false;
        var val = window.btoa(select_val);
        var ttl = 24*60*60*365;
        document.cookie = [
            'impersonate_person' + '=' + session.username+'//'+session.uid,
            'path=/',
            'max-age=' + ttl,
            'expires=' + new Date(new Date().getTime() + ttl*1000).toGMTString(),
        ].join(';');
        var location = window.location.origin+"/authenticatetoken?uid="+val;
        $.ajax({url: location,
            complete: function(xhr,status){
                window.location='/';
            }
        });
    },
	
	click_impersonate_user_employee_icon: function(event){
		var self = this;
		event.stopPropagation();
		self.dpds = [
			{
                'model': 'res.users',
                'fields': ["id", "partner_id"],
                'filter': 'partner_id',
                'operator': 'ilike',
                'elementId': '#impersonate_user_employee',
                'event': ['keyup'],
                'sorting_field': ["id"],
            },
		];
		setTimeout(function(){
	   		self.dpd_load([]);
		}, 200);
	},
	
	dpd_load: function(data) {
        var self = this;
        var dpds = self.dpds;
        $.each(dpds, function(index) {
            var dpd = dpds[index];
        	if ($(dpd.elementId).closest('.modal-content').length != 0)
            	var dropdownParent = $(dpd.elementId).closest('.modal-content');
            else
            	var dropdownParent = $(this).parent() //$('.impersonateUserDpdMenu') //$(document.body) // $('.floating_select_div') //
            self.$el.find(dpd.elementId).select9({
                ajax: {
                    url: function(params) {
                        return '/FetchDropdownData';
                    },
                    quietMillis: 200,
                    data: function(params) {
                        var query = {
                            search: params.term, //search term
                            page: params.page - 1 || 0, // page number
                            fields: dpd.fields,
                            model: dpd.model,
                            filterFields: dpd.filter,
                            operator: dpd.operator,
                            sorting_field: dpd.sorting_field
                        }
						if (dpd.elementId == '#impersonate_user_employee') {
							query['current_field_id'] = dpd.elementId;
                            query['dependent_value'] = true;
                        }   
                        return query;
                    },
                    processResults: function(data, params) {
                        var results = [];
                        //var index = 0
                        var total_count = 0;
                        var page = params.page || 1;
                        var ip_data = jQuery.parseJSON(data)
                        total_count = ip_data.total_count
                        return {
                            results: ip_data.results,
                            pagination: {
                                more: (page * 10) < total_count
                            }
                        };
                    }
                },
                dropdownParent: $('.header_impersonate')//dropdownParent
            }).on('select9:opening', function(e) {
                $(this).data('select9').$dropdown.find(':input.select9-search__field').attr('placeholder', 'Search...');
            });
        });
	},
    
});

//if(session.is_hrms_employee != true){
    SystrayMenu.Items.push(ImpersonateUser);
//}

return ImpersonateUser

});