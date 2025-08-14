odoo.define('hr_xploria.res.contacts', function (require) {

"use strict";
var core = require('web.core');
var AbstractAction = require('web.AbstractAction');
var rpc = require('web.rpc'); 
var QWeb = core.qweb;
var framework = require('web.framework');
var session = require('web.session');
var ajax = require('web.ajax');

var contacts_profile_tree_view_action = AbstractAction.extend({
    init : function(parent, options){
        var self=this;
        self._super(parent, options);
        this.filter_dict = options.prev_search_from_form || {};
		this.form_action_id = false;        
    },

    events: {
        'click .open_contacts_form_view' : 'open_contacts_form_view',
        'click .create_contacts_profile' : 'create_contacts_profile',
        'keyup #contacts_search_filter' : 'contacts_search_filter',
        'search #contacts_search_filter' : 'contacts_search_filter',
    },

    start: function(){
        var self = this;
        self.$el.empty();
        if(!(jQuery.isEmptyObject(self.filter_dict))){
			self.search_data = {'order':'1 asc','start':0,'length':10,'search':self.filter_dict};
		}
		else{
			self.search_data = {'order':'1 asc','start':0,'length':10,'search':''};
        }
        // self.$el.append(QWeb.render('ContactsTreeView', {
        //     'session': session, 'data' :result,
        // }));
        rpc.query({ 
            model: 'res.partner', 
            method: 'get_partner_details',
            args: [self.search_data],
       }).then(function(result){
            //console.log(result, self.search_data);
            var totalRecords=result.length;
            //console.log('totalRecords : ',totalRecords);

            $('.headerKeyAttributes').empty().append(QWeb.render('contactTreeHeader'));
            self.$el.append(QWeb.render('ContactsTreeView', {
                'session': session, 'data' :result.data,
            }));
            var contacts_tree_view_table = self.$el.find('#contacts_tree_view_table').dataTable({
                searching: true,
                order: [[ 0, "asc" ]],
                "processing": true,
                "bLengthChange": false,
                info: true,
                "serverSide": true,
                "language": {
                    sLengthMenu: "_MENU_ Rows",
                    sSearch: "",
                    "info": "_START_ - _END_ of _TOTAL_"
                },
                fnRowCallback:function(nRow, aData, iDisplayIndex){
                    return nRow;
                },
                "fnDrawCallback": function(oSettings) {
                    $('.dataTables_filter').hide();
                    if (totalRecords < 10) {$('.dataTables_paginate').hide();}
                    else{$('.dataTables_paginate').show();}
                    if(totalRecords == 0){$('.dataTables_info').hide();}
                    else{$('.dataTables_info').show();}
                },
                "ajax": function (data, callback, settings) {
                    //console.log('ajax data : ',data, self.filter_dict)
                    var searchData={};
                    searchData.start=data.start;
                    searchData.length=data.length;
                    searchData.search = data.search.value;
                    searchData.order=(data.order[0].column+1)+' '+data.order[0].dir
                    rpc.query({
                        model: 'res.partner',
                        method: 'get_partner_details',
                        args: [searchData],
                }).then(function(result){
                    //console.log('result : ',result);
                    var resultData={};
                    totalRecords=result.length;
                    resultData['draw']=data['draw'];
                    resultData['recordsTotal']=totalRecords;
                    resultData['recordsFiltered']=totalRecords;
                    resultData['data']=result.data;
                    //console.log(resultData);
                    callback(resultData);
                });
                },
                createdRow: function(row, data, index) {
                    //console.log("crtdRow : ", row, data);
                    if(!$(row).hasClass('contacts_profile_tree')){
                        QWeb.render('contacts_profile_new_row', {res: data});
                        $(row).attr('id', data[4]);
                        $(row).addClass('contacts_profile_tree');
                        var i=0;
                        $(row).find('td').each(function(){
                            i++;
                            if(i==1){
                                $(this).addClass('open_contacts_form_view');
                            }
                            //console.log($(this).val());
                        });
                    }
                },
                deferLoading: totalRecords
            });

       });
    },
    contacts_search_filter : function(event){
        var self = this;
        self.filter_dict = $('#contacts_search_filter').val();
        var contacts_tree_view_table = self.$el.find('#contacts_tree_view_table').DataTable();
        contacts_tree_view_table.search(self.filter_dict).draw();
    },

    create_contacts_profile: function(event){
		var self= this;
//		sessionStorage.setItem('partner_id', JSON.stringify({"id":$(event.currentTarget).closest('tr').attr('id')}));
		self.do_action({
			'type': 'ir.actions.client',
			'tag': 'hr.xploria.contacts.profile.form.view',
			'target': 'current',
			'create': true,
		});
		self.destroy();
	},

    open_contacts_form_view: function(event){
		var self= this;
        // console.log($(event.currentTarget).closest('tr').attr('id'));
		self.do_action({
			'type': 'ir.actions.client',
			'tag': 'hr.xploria.contacts.profile.form.view',
			'target': 'current',
		});
		sessionStorage.setItem('partner_id', JSON.stringify({"id":$(event.currentTarget).closest('tr').attr('id')}));
		self.destroy();
	},
    destroy: function() {
        $('.headerKeyAttributes').empty();
        this._super.apply(this, arguments);
    },

});

var contacts_profile_form_view_action =  AbstractAction.extend({
    init : function(parent, options){
        var self=this;
		self._super(parent, options);
		options = options || {};
		self.partnerId = options.form_id || false;
		self.create = options.create || false;
		self.handle_configuration_error = false;
		self.prev_search_filter_data = options.previous_search_filter || '';
		self.country_code = '+91';
		self.navigate_back_tree_view = false;
		self.is_edit_mode = false;
		self.create = sessionStorage.getItem('partner_id') === null ? true : false ;
		//Existing contacts Form View
		if(self.create == false){
			var partner_session = JSON.parse(sessionStorage.getItem('partner_id'));
			self.partnerId = partner_session['id'];
		}
//        sessionStorage.removeItem('partner_id');
    },

    events: {
        'click #action_save_contact_form': 'click_save_contact_profile_header',
        'click #contact_form_back': 'contact_form_back',
        'blur #zip_name': 'contact_zipcode_change',
        'blur #res_contacts_bank_zipcode': 'contact_bank_zipcode_change',
        'blur #res_contacts_ifsc_code': 'change_res_contacts_ifsc_code',
        'change #partner_addr_country': 'clear_partner_addr_state',
        'change #res_contacts_bank_country': 'clear_partner_bank_addr_state',
        'click #res_partner_is_company' : 'click_res_partner_is_company',

        'blur #res_partner_gst_number': 'blur_res_partner_gst_number',
    },
    start : function(){
        var self = this;
        self.$el.empty();
        self.dpds = [{'model': 'res.country.state','fields': ["id", "name"],'filter': 'name','operator': 'ilike','elementId': '#partner_addr_state','event': ['keyup'],'sorting_field': ["id"],},
					{'model': 'res.country','fields': ["id", "name"],'filter': 'name','operator': 'ilike','elementId': '#partner_addr_country','event': ['keyup'],'sorting_field': ["id"],},
                    {'model': 'res.country.state','fields': ["id", "name"],'filter': 'name','operator': 'ilike','elementId': '#res_contacts_bank_state','event': ['keyup'],'sorting_field': ["id"],},
					{'model': 'res.country','fields': ["id", "name"],'filter': 'name','operator': 'ilike','elementId': '#res_contacts_bank_country','event': ['keyup'],'sorting_field': ["id"],},];

        rpc.query({
            model: 'res.partner',
            method: 'get_partner_form_data',
            args: [parseInt(self.partnerId)],
       }).then(function(result){
            var partner_data = {};
            var bank_data = {};
            partner_data =  result['data'];

            $('.headerKeyAttributes').empty().append(QWeb.render('contactFormHeader',{
                'data':partner_data['name'],
            }));
			$('.headerKeyAttributes .contacts_breadcrumb_data').text(partner_data['name'])
            self.$el.append(QWeb.render('partner_contacts',{
                'data' :partner_data,
            }));
            if(('is_company' in partner_data && partner_data['is_company'] == true) || self.create == true){
                self.$el.find('#res_partner_is_company').prop('checked', true);
                self.click_res_partner_is_company();
            } else {
                self.$el.find('#res_partner_is_company').prop('checked', false);
                self.click_res_partner_is_company();
            }
            self.dpd_load(partner_data);
       });
    },

    click_res_partner_is_company:function(event){
        var self = this;
        if(self.$el.find('#res_partner_is_company').prop('checked')){
            self.$el.find("#res_partner_gst_number").attr("disabled", false);
        } else {
            self.$el.find("#res_partner_gst_number").attr("disabled", true);
        }
    },

    blur_res_partner_gst_number: function(event){
        var self = this;
        var gst_number = $(event.currentTarget).val();
        if(gst_number && self.$el.find('#res_partner_is_company').prop('checked')){
            gst_number = gst_number.trim();
            rpc.query({
                model: 'company.gst.details',
                method: 'fetch_company_details',
                args: [gst_number],
            }).then(function(result) {
                if(result && result['data_found']){
                    self.$el.find('#partner_name').val(result['company_name']);
                    self.$el.find('#street_name').val(result['street1']);
                    self.$el.find('#street2_name').val(result['street2']);
                    self.$el.find('#zip_name').val(result['zipcode']).trigger("blur");
                }
            });
        }
    },

    contact_zipcode_change: function(events){
        var self = this;
        self.zipcode_change(events, '#zip_name', '#city_name', '#partner_addr_state', '#partner_addr_country');
    },

    contact_bank_zipcode_change: function(events){
        var self = this;
        self.zipcode_change(events,'#res_contacts_bank_zipcode','#res_contacts_branch_city','#res_contacts_bank_state','#res_contacts_bank_country');
    },

    click_save_contact_profile_header : function(events){
        var self = this;
        var data = self.get_form_data();
        if(data['name'] == ''){
            $.toast({
                text: 'Please Enter the Name',
                heading: 'Warning',
                showHideTransition: 'slide',
                icon: 'error',
                position: 'top-right',
                loader: true,
                stack : 1,
                hideAfter : 10000,
                loaderBg: '#FFB91D'
            });
        } else {
            rpc.query({
                model: 'res.partner',
                method: 'save_partner_data',
                args: [parseInt(self.partnerId),data],
           }).then(function(result){
                if(result != false){
                    $.toast({
                        heading: 'Success',
                        text: 'Made Changes to the Contact Successfully',
                        showHideTransition: 'slide',
                        icon: 'success',
                        position: 'top-right',
                        loader: true,
                        stack : 1,
                        hideAfter : 5000,
                        loaderBg: '#FFB91D'
                    });
                    self.do_action({
                        type: 'ir.actions.client',
                        tag: 'hr.xploria.contacts.profile.tree.view',
                        target: 'current',
                    });
                    self.destroy();
                }
           });
        }
    },

    contact_form_back: function(event){
		var self = this;
		self.do_action({
			type: 'ir.actions.client',
			tag: 'hr.xploria.contacts.profile.tree.view',
			target: 'current',
			'prev_search_from_form' : self.prev_search_filter_data,
		});
		self.destroy();
	},


    zipcode_change: function(events,zip,city,state,country){
		var self = this;
		var resultData = {};
		var zipcode = self.$el.find(zip).val();

		if (zipcode.length != 0) {
            $.ajax({
                type: 'POST',
                url: "https://maps.googleapis.com/maps/api/geocode/json?address=" + zipcode + "&key=AIzaSyCHuFKgLi0e8J1nLhGlS_SKgBgZrJjeOpw",
                success: function(resultData) {
                    //console.log('ResultData',resultData)
                    if(resultData['results'].length>0){
                        resultData['results'][0]['address_components'].forEach((element) => {
                            if ($.inArray('locality', element['types']) === 0){
                                self.$el.find(city).val(element['long_name']);
                            }
                            (async () => {if ($.inArray('country', element['types']) === 0){
                                rpc.query({
                                    model: 'res.country',
                                    method: 'search_read',
                                    args: [
                                        [
                                            ["name", "=", element['long_name']]
                                        ]
                                    ],
                                    fields: ['id', 'name']
                                }).then(function(result) {
                                    if (result && result[0]) {
                                        var $newOption = $("<option selected='selected'></option>").val(result[0]['id']).text(result[0]['name']);
                                        self.$el.find(country).append($newOption).trigger('change');
                                    }
                                });
                            }
                            await new Promise(resolve => setTimeout(resolve, 100));
                            if ($.inArray('administrative_area_level_1', element['types']) === 0){
                                rpc.query({
                                    model: 'res.country.state',
                                    method: 'search_read',
                                    args: [
                                        [
                                            ["name", "=", element['long_name']]
                                        ]
                                    ],
                                    fields: ['id', 'name']
                                }).then(function(result) {
                                    if (result && result[0]) {
                                        var $newOption = $("<option selected='selected'></option>").val(result[0]['id']).text(result[0]['name']);
                                        self.$el.find(state).append($newOption).trigger('change');
                                    }
                                });
                            }})();
                        });
                    }
                },
                error: function() {
                    console.log("Error in Geolocation API");
                    $.toast({
                        heading: 'Validation Error(s)',
                        text: 'Please Enter Valid Zip Code',
                        showHideTransition: 'slide',
                        icon: 'success',
                        position: 'top-right',
                        loader: true,
                        stack : 1,
                        hideAfter : 5000,
                        loaderBg: '#FFB91D'
                    });
                    return false;
                }
            });
		}
	},

    get_form_data : function(event){
        var form_data = {};
        var self = this;
        form_data['name'] = self.$el.find('#partner_name').val();
        form_data['website'] = self.$el.find('#website_name').val();
        form_data['email'] = self.$el.find('#email_name').val();
        form_data['phone'] = parseInt(self.$el.find('#phone').val());
        form_data['street'] = self.$el.find('#street_name').val();
        form_data['street2'] = self.$el.find('#street2_name').val();
        form_data['city'] = self.$el.find('#city_name').val();
        if (self.$el.find('#partner_addr_country').val())
			form_data['country_id'] = parseInt(self.$el.find('#partner_addr_country').val());
		if (self.$el.find('#partner_addr_state').val())
			form_data['state_id'] = parseInt(self.$el.find('#partner_addr_state').val());
        form_data['zip'] = parseInt(self.$el.find('#zip_name').val());
        form_data['ifsc_code'] = self.$el.find('#res_contacts_ifsc_code').val();
        form_data['bank_name'] = self.$el.find('#res_contacts_bank_name').val();
        form_data['branch_name'] = self.$el.find('#res_contacts_branch_name').val();
        form_data['branch_address'] = self.$el.find('#res_contacts_bank_address').val();
        form_data['bank_account_number'] = self.$el.find('#res_contacts_bank_account_name').val();
        form_data['name_as_per_bank_records'] = self.$el.find('#res_contacts_name_as_per_bank_records').val();
        form_data['branch_state'] = self.$el.find('#res_contacts_bank_state').val();
        form_data['branch_country'] = self.$el.find('#res_contacts_bank_country').val();
        form_data['branch_city'] = self.$el.find('#res_contacts_branch_city').val();
        form_data['branch_zipcode'] = self.$el.find('#res_contacts_bank_zipcode').val();
        form_data['gst_number'] = self.$el.find('#res_partner_gst_number').val();
        if(self.$el.find('#res_partner_is_company').prop('checked')){
            form_data['is_company'] = true;
        } else {
            form_data['is_company'] = false;
        }
		form_data['internal_notes'] = CKEDITOR.instances['internal_notes_editor'].getData();
        return form_data;
    },

    change_res_contacts_ifsc_code: function(event) {
        var self = this;
        if(self.$el.find('#res_contacts_ifsc_code').val() != ''){
            $.ajax({
                type: 'GET',
                url: "https://ifsc.razorpay.com/" + self.$el.find('#res_contacts_ifsc_code').val(),
                success: function(resultData) {
                    self.valid_ifsc = true;
                    var zipCodeRegex = /\d{6}/;
                    var final_address = '';
                    resultData['ADDRESS'] = resultData['ADDRESS'].trim(".");
                    self.$el.find('#res_contacts_bank_name').val(resultData['BANK']);
                    self.$el.find('#res_contacts_branch_name').val(resultData['BRANCH']);
                    self.$el.find('#ifsc_addr_data').attr('data_address', resultData['ADDRESS'].slice(0, -7)).attr('data_city', resultData['CITY']).attr('data_state', resultData['STATE'])
                    var zipcodegroup = zipCodeRegex.exec(resultData['ADDRESS'])
                    if(zipcodegroup)
                        var zipcode = zipcodegroup[0]
                    else
                        var zipcode = ''
                    var address = resultData['ADDRESS'].slice(0, -7) + ` ` + resultData['CITY'] + `, ` + resultData['STATE'];
                    var final_address = resultData['ADDRESS'].toUpperCase();
                    self.$el.find('#res_contacts_branch_name_tooltip').attr('data-bs-original-title', address);
                    self.$el.find('#res_contacts_branch_name_tooltip').attr('aria-label', address);
                    if(resultData && resultData['STATE']){
                        rpc.query({
                            model: 'res.country.state',
                            method: 'search_read',
                            args: [
                                [
                                    ["name", "=ilike", resultData['STATE']]
                                ]
                            ],
                            fields: ['id', 'name','country_id']
                        }).then(function(result) {
                            if (result && result[0]) {
                                final_address = final_address.replace(result[0]['name'], '');
                                final_address = final_address.replace(result[0]['country_id'][1], '');
                                final_address = final_address.replace(zipcode, '');
                                final_address = final_address.replace(resultData['CITY'], '');
                                final_address = final_address.replace(resultData['STATE'], '');
                                var final_adddr_list = final_address.split(' ');
                                var final_address_data = '';
                                $.each(final_adddr_list, function(index, value) {
                                    if(value.replace(',','').replace('-','').trim() != ''){
                                    if(value.includes(','))
                                        final_address_data = final_address_data + ' ' + value.replace(',','') + ', ';
                                    else
                                        final_address_data = final_address_data + ' ' + value;}
                                });
                                (async () => {var $newOption = $("<option selected='selected'></option>").val(result[0]['country_id'][0]).text(result[0]['country_id'][1]);
                                self.$el.find('#res_contacts_bank_country').append($newOption).trigger('change');
                                await new Promise(resolve => setTimeout(resolve, 100));
                                self.$el.find('#res_contacts_bank_address').val(final_address_data.replace(/,\s*$/, ""));
                                var $newOption = $("<option selected='selected'></option>").val(result[0]['id']).text(result[0]['name']);
                                self.$el.find('#res_contacts_bank_state').append($newOption).trigger('change');})();

                            }
                        });
                    }
                    self.$el.find('#res_contacts_branch_city').val(resultData['CITY']);
                    self.$el.find('#res_contacts_bank_zipcode').val(zipcode);
                },
                error: function(resultData) {
                    if(event.type != 'keyup'){
                        $.toast({
                            text: 'Enter Valid IFSC Code',
                            heading: "Warning",
                            showHideTransition: 'slide',
                            icon: 'error',
                            position: 'top-right',
                            loader: true,
                            stack : 1,
                            hideAfter : 5000,
                            loaderBg: '#FFB91D'
                        });
                    }
                    self.valid_ifsc = false;
                    self.$el.find('#res_contacts_branch_name_tooltip').attr('data-bs-original-title', '');
                    self.$el.find('#res_contacts_branch_name_tooltip').attr('aria-label', '');
                }
            });
        } else {
            self.valid_ifsc = true;
            self.$el.find('#res_contacts_bank_name').val('');
            self.$el.find('#res_contacts_branch_name').val('');
            self.$el.find('#ifsc_addr_data').attr('data_address','');
            self.$el.find('#ifsc_addr_data').attr('data_zipcode', '');
            self.$el.find('#res_contacts_branch_name_tooltip').attr('data-bs-original-title', '');
            self.$el.find('#res_contacts_branch_name_tooltip').attr('aria-label', '');
        }
    },

    clear_partner_addr_state: function(events){
        var self = this;
        self.$el.find('#partner_addr_state').val('').text('');
    },

    clear_partner_bank_addr_state: function(events){
        var self = this;
        self.$el.find('#res_contacts_bank_state').val('').text('');
    },

    dpd_load: function(data){
		var self = this;
		var dpds = self.dpds;
		$.each(dpds, function(index) {
		var dpd = dpds[index];
		self.$(dpd.elementId).select9({
	        ajax: {
	            url: function (params) {
	                return '/FetchDropdownData';
	            },
	            quietMillis: 200,
	            data: function (params) {
	                var query = {
	                    search: params.term,
                        page: params.page-1 || 0,
                        fields: dpd.fields,
                        model: dpd.model,
                        filterFields: dpd.filter,
                        operator: dpd.operator,
                        sorting_field: dpd.sorting_field
	                }
					if(dpd.elementId == '#partner_addr_state'){
                    	query['current_field_id']=dpd.elementId;
                    	query['dependent_value']= parseInt(self.$('#partner_addr_country').val());
                    }
                    else if(dpd.elementId == '#res_contacts_bank_state'){
                    	query['current_field_id']=dpd.elementId;
                    	query['dependent_value']= parseInt(self.$('#res_contacts_bank_country').val());
                    }
	                // Query parameters will be ?search=[term]&page=[page]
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
	          }
	      });
		});
    },

    destroy: function() {
        $('.headerKeyAttributes').empty();
        sessionStorage.removeItem('partner_id');
        this._super.apply(this, arguments);
    },
});

core.action_registry.add('hr.xploria.contacts.profile.tree.view', contacts_profile_tree_view_action);
core.action_registry.add('hr.xploria.contacts.profile.form.view', contacts_profile_form_view_action);
    
});