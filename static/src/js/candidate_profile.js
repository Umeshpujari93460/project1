odoo.define('hr_xploria.candidate_profile', function(require) {
    "use strict";
    var core = require('web.core');
    var AbstractAction = require('web.AbstractAction');
    var rpc = require('web.rpc');
    var QWeb = core.qweb;
    var ajax = require('web.ajax');
    var session = require('web.session');
    //var framework = require('web.framework');
    var utils = require('web.utils');
    
    var candidate_profile_tree_view_action = AbstractAction.extend({
        
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            this.form_action_id = false;
            this.filter_dict = options.prev_search_from_form || {};
            this.quick_invite_country_code = '+91';
            this.default_status_filter = 'All';
            self.search_data = {
                'order': 'cp.create_date desc',
                'start': 0,
                'length': 10
            };
        },
        
        events : {
			'click .admin_show_employees_tree_view':'show_employee_tree_view',
			'click .check_all':'check_all',
            'click .actions_candidate_profile_input': 'click_actions_candidate_profile_input',
            'click .accept_selected_candidate': 'click_accept_selected_candidates_form',
            'click .reject_selected_candidate' : 'click_reject_selected_candidate',
			'change input[name=candidate_status_group_filter]':'change_candidate_status_group_filter',
			'click .candidate_profile_tree_data' : 'open_candidate_form_view',
			'click .create_candidate': 'click_admin_create_candidate_form',
		},
        
        start: function() {
            var self = this;
            self.$el.empty();
            self.dpds = [];
            rpc.query({
                model: 'candidate.profile',
                method: 'get_candidate_data',
                args: [self.search_data],
            }).then(function(result) {
			if(result && result['has_access']){
				$('.headerKeyAttributes').empty().append(QWeb.render('CandidateProfileTreeHeader',{ 'session': session}));
                var totalRecords = result.count;
                self.form_action_id = result['form_action_id'];
                self.fields = ["","candidate_internal_id", "candidate_name","date_of_joining","work_location", "personal_email", "mobile", "alternate_mobile","date_of_joining", "is_active" ,"status"];
                self.$el.append(QWeb.render('candidateProfileTreeView', {
                    result: result.data, 'session': session
                }));
                var candidate_profile_table = self.$el.find("#candidate_profile_tree_view_table").dataTable({
                    paging: true,
                    searching: true,
                    info: true,
                    "bLengthChange" : false,
                    "processing": true,
                    "serverSide": true,
                    order: [[ 1, "desc" ]],
                    "oLanguage": {
                       "sInfo" : " _START_ - _END_ of _TOTAL_ entries", 
                    },
                    "columnDefs": [{
                            'orderData': [10],
                            'targets': [2]
                        }, {
                            'targets': [10],
                            'visible': false,
                            'searchable': false
                        }, {
                            'targets': [9],
                            'orderable': false
                        }, {
                            'targets': [0],
                            'orderable': false
                        }
                    ],
                    fnRowCallback: function(nRow, aData, iDisplayIndex) {
                        return nRow;
                    },
                    
                    // Will show datatable info only if the record count is more than 10
                    "fnDrawCallback": function(oSettings) {
                        if (totalRecords <= 10) {$('.dataTables_paginate').hide();}
                        else{$('.dataTables_paginate').show();}
                        if(totalRecords == 0){$('.dataTables_info').hide();}
                        else{$('.dataTables_info').show();}
                    },
                    
                    "ajax": function(data, callback, settings) {
                        var searchData = {};
                        searchData.start = data.start;
                        searchData.length = data.length;
                        searchData.order = self.fields[data.order[0].column] + ' ' + data.order[0].dir;
                        var filter_dict = {};
                        var dtsr = '';
                        var selectedStatus = [];
                        if (data.search.value.length > 0) {
                            dtsr = (self.$el.find('#candidate_search_filter').val().trim());
                            //var vall = dtsr.split(',');
                            $('input:checkbox[name=candidate_status_group_filter]:checked').each(function(index){
					          	selectedStatus[index] = $(this).val();
					        });
					        if(selectedStatus.length > 0){
					        	filter_dict['status_filter']=selectedStatus;
                                filter_dict['company_id'] = self.$el.find("#company_select_id").val();
					        	var dtsr_arr = dtsr.split(',')
	                            if(JSON.stringify(dtsr_arr) == JSON.stringify(filter_dict['status_filter']))
	                            {
									dtsr='';
								}
					        }
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        } else {
                            filter_dict['company_id'] = self.$el.find("#company_select_id").val();
                            $('input:checkbox[name=candidate_status_group_filter]:checked').each(function(index){
					          	selectedStatus[index] = $(this).val();
					        });
					        if(selectedStatus.length > 0){
					        	filter_dict['status_filter']=selectedStatus;
					        }
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        }
                        // replacing quotes to avoid issue in query
                        searchData.search = searchData.search.replace("'", "''");
                        if (self.filter_dict) {
                            $("input[aria-controls=candidate_profile_tree_view_table]").val(self.filter_dict['global_search_value'])
                        }
                        searchData.globalSearch = self.globalSearch;
                        rpc.query({
                            model: 'candidate.profile',
                			method: 'get_candidate_data',
                            args: [searchData],
                        }).then(function(result) {
                            totalRecords = result.count;
                            var resultData = {};
                            resultData['draw'] = data['draw'];
                            resultData['recordsTotal'] = totalRecords;
                            resultData['recordsFiltered'] = totalRecords;
                            resultData['data'] = result.data;
                            callback(resultData);
                            $('[data-bs-toggle="tooltip"]').each(function() {
                                var options = {html: true, title: $(this).attr('ttitle')};
                                $(this).tooltip(options);
                            });
                        });
                    },
                    
                    createdRow: function(row, data, index) {
                        if (self.filter_dict) {
                            $("input[aria-controls=candidate_profile_tree_view_table]").val(self.filter_dict['global_search_value'])
                        }
                        if (!$(row).hasClass('candidate_profile_tree')) {
                            var renRow = QWeb.render('candidate_profile_new_row', {res: data});
                            var newRow = jQuery.parseHTML(renRow)[1].cells;
                            var i = 0;
                            $(row).find('td').each(function() {
                                $(this).html(newRow[i].innerHTML);
                                $(this).attr("style",$(newRow[i]).attr("style")); 
                                if(i!=0){
                                    $(this).attr('class', 'candidate_profile_tree_data');
                                }
                                i++;
                            });
                            $(row).attr('id', data[0]);
                            $(row).addClass('candidate_profile_tree');
                        }
                        var count = 0;
                        $('[data-bs-toggle="tooltip"]').each(function() {
                            var options = {html: true, title: $(this).attr('ttitle')};
                            $(this).tooltip(options);
                        });
                    },
                    deferLoading: totalRecords
                });
	                $("input[aria-controls=candidate_profile_tree_view_table]").unbind();
	                $("input[aria-controls=candidate_profile_tree_view_table]").bind('keyup', function(event) {
	                    self.filter_dict['global_search_value'] = this.value;
	                    candidate_profile_table.fnFilter(this.value);
	                });
	                self.$el.find('.dataTables_filter').hide();
	                $('#candidate_search_filter').bind('keyup', function(event) {
	                    self.filter_dict['global_search_value'] = $('#candidate_search_filter').val();
                        /*if(self.filter_dict != ''){
						    self.$el.find('.employee_ftr_search_btn').hide();
						    self.$el.find('.employee_ftr_clear_btn').show();
					    }
					    else{
							self.$el.find('.employee_ftr_search_btn').show();
					    	self.$el.find('.employee_ftr_clear_btn').hide();
						}
                        self.filter_dict['from_date'] = self.search_start_date;
                        self.filter_dict['to_date'] = self.search_end_date;*/
					    var candidate_profile_table_search = self.$el.find('#candidate_profile_tree_view_table').DataTable();
					    candidate_profile_table_search.search(self.filter_dict).draw();
	                });
                }
                else{
					self.show_employee_tree_view();
				}
			});
        },
        
        show_employee_tree_view: function(event){
			var self = this;
			self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.candidate.profile.tree.view',
                'target': 'current',
                'id': self.form_action_id,
            });
            self.destroy();
		},
		
		click_admin_create_candidate_form: function() {
            var self = this;
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.temporary.candidate.profile.form.view',
                'target': 'current',
                'id': self.form_action_id,
                'create': true,
            });
            self.destroy();
        },
		
		open_candidate_form_view: function(event) {
            var self = this;
            sessionStorage.setItem('candidate_profile_id', JSON.stringify({
                "id": $(event.currentTarget).closest('tr').attr('id')
            }));
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.temporary.candidate.profile.form.view',
                'target': 'current',
                'form_id': $(event.currentTarget).closest('tr').attr('id'),
                'id': self.form_action_id,
            });
            self.destroy();
        },
		
		click_reject_selected_candidate : function(event){
			var self = this;
            var ids = self.get_selected_ids();
            rpc.query({
                model: 'candidate.profile',
                method: 'reject_candidate_data',
                args: [ids],
            }).then(function(result) {
                self.start();
            });
		},
		
		click_accept_selected_candidates_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            rpc.query({
                model: 'candidate.profile',
                method: 'accept_candidate_data',
                args: [ids],
            }).then(function(result) {
                self.start();
            });
        },
		
		click_actions_candidate_profile_input: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            $('.candidate_action_btn').attr('disabled', true);
            if(ids.length > 0){
				if($('input:checkbox[name=candidate_status_group_filter]:checked').val() == 'Submitted' || $('input:checkbox[name=candidate_status_group_filter]:checked').val() == 'Initiated'){
					$('.candidate_action_btn').removeAttr('disabled');	
				}
            }
        },
         
         check_all: function(event){
            var self = this;
            var check = $('.check_all').prop('checked');
            $('.chk').prop('checked', check);
            var ids = self.get_selected_ids();
            $('.candidate_action_btn').attr('disabled', true);
            if(ids.length > 0){
				if($('input:checkbox[name=candidate_status_group_filter]:checked').val() == 'Submitted' || $('input:checkbox[name=candidate_status_group_filter]:checked').val() == 'Initiated'){
					$('.candidate_action_btn').removeAttr('disabled');	
				}
            }
        },
        
        get_selected_ids: function(){
            var self=this;          
            var selectedIds=[];
            $('.chk').each(function(element){
                var element=$(this)[0];
                if($(element).prop('checked')){
                    selectedIds.push(parseInt(element.id));
                }
            });     
            return selectedIds;
        },
		
		change_candidate_status_group_filter: function(event){
			var self = this;
			var filter_dict = {};
			var selectedStatus = [];

			if($(event.currentTarget).val()=='All'){
				$('input:checkbox[name=candidate_status_group_filter]').prop('checked',false)
				self.$el.find('#candidate_ftr_all').prop('checked',true);
			}
			else{
				self.$el.find('#candidate_ftr_all').prop('checked',false);
			}

			$('input:checkbox[name=candidate_status_group_filter]:checked').each(function(index){
				selectedStatus[index] = $(this).val();
	        });
	        filter_dict['status_filter']=selectedStatus;
            var candidate_profile_table = self.$el.find('#candidate_profile_tree_view_table').DataTable();

		    if(selectedStatus.length > 0){
				candidate_profile_table.search(filter_dict['status_filter']).draw();
			} else {
				self.$el.find('#candidate_ftr_all').prop('checked',true);
				candidate_profile_table.search([]).draw();
			}
		},

		destroy: function() {
            $('.headerKeyAttributes').empty();
            this._super.apply(this, arguments);
        },

    });

    var candidate_profile_form_view_action = AbstractAction.extend({
		init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            self.country_code = '+91';
            self.alt_country_code = '+91';
            self.image = false;
            self.validation_from = false;
            self.employee_profile_status = false;
            self.show_employee_view = false;
            self.CandidateProfileId = options.form_id || false;
            self.create = options.create || false;
            if (self.create == false) {
                if (sessionStorage.getItem('candidate_profile_id') === null) {
                    this.do_action({
                        type: 'ir.actions.client',
                        tag: 'hr.xploria.temporary.candidate.profile.tree.view',
                        target: 'current',
                    });
                } else {
                    var candidate_profile_session = JSON.parse(sessionStorage.getItem('candidate_profile_id'));
                    self.CandidateProfileId = candidate_profile_session['id'];
                }
            }
        },

        events: {
			'click .menu-left-steps': 'toggle_menu',
            'click .site-content': 'action_mouse_up',
			'click .aside-div .nav-item a': 'click_aside_nav',
			'click .evi-calender-alt-2': 'click_init_calendar_icon',
			'focus .employee_mobile_country_code':'change_employee_mobile_country_code',
            'focus .employee_alt_mobile_country_code':'change_employee_alt_mobile_country_code',
            'click .nextEmployeeTab': 'click_nextEmployeeTab',
            'click .previousEmployeeTab': 'click_previousEmployeeTab',

            'click .action_save_candidate_profile_form': 'save_candidate_profile_form',

            'click .validateSalaryStructurePassword' : 'validate_salary_structure_password',
            'click .refreshSalaryStructurePassword' : 'refresh_salary_structure_password',
            'keyup #salaryStructurePassword': 'keyup_salaryStructurePassword',
            //'click .addSalaryStructureDetailsBlock' : 'add_salary_structure_details_bock',
            'click .add_salary_structure_detail_row' : 'add_salary_structure_detail_row',
            'click .delete_employee_salary_structure' : 'delete_employee_salary_structure',
            'click .save_editable_employee_salary_structure' : 'save_editable_employee_salary_structure',
            'click .edit_employee_salary_structure' : 'edit_employee_salary_structure',
            'click .save_salary_structure': 'save_salary_structure',
            'change #show_employee_view':'show_salary_structure_employee_view',
            'change .salaryComponents' : 'change_employee_salary_payslip_component',

            'click .add_supporting_documents_row' : 'add_supporting_documents_row',
            'click .delete_employee_supporting_document' : 'delete_supporting_documents_row',
            'change .documentType' : 'change_employee_supporting_document_type',
            'dragover #employee_supporting_documents_label': 'dragPreventDefault',
            'dragenter #employee_supporting_documents_label': 'dragPreventDefault',
            'drop #employee_supporting_documents_label': 'dragPreventDefault',
            'change .employee_supporting_documentsClass': 'change_employee_supporting_document',
            'click .save_editable_employee_supporting_document' : 'save_editable_employee_supporting_document',
            'click .edit_employee_supporting_document' : 'edit_employee_supporting_document',
            'click .save_supporting_documents': 'save_supporting_documents',
            'click .download_employee_supporting_document' : 'click_download_supporting_document',
            'click .delete_DocContent':'click_delete_candidate_file',

            'click .view_separateViewDocs' : 'click_view_candidate_file',
            'click .audit_trail_nav': 'click_candidate_audit_trail_tab_content',
            'click #employee_email_audit_trail': 'render_email_audit_details',

            'click .convert_candidate_into_employee' : 'convert_candidate_into_employee',
            'focus .employee_invite_mobile_countrycode':'change_employee_invite_mobile_countrycode',
            'change input[name=personal_credential__candidate_show]':'check_personal_credential_show',
            'click .save_candidate_and_invite_profile' : 'save_candidate_and_invite_profile',
            'click .generate_offer_letter' : 'generate_offer_letter',
            'click .generate_appointment_letter' : 'generate_appointment_letter',
            'click .download_candidate_offer_letter' : 'download_offer_letter',
            'click .download_candidate_appointment_letter' : 'download_appointment_letter',
            'click .view_candidate_offer_letter' : 'click_view_candidate_file',
            'click .view_candidate_appointment_letter' : 'click_view_candidate_file',
            'click .send_mail_candidate_offer_letter' : 'send_mail_candidate_offer_letter',
            'click .send_mail_candidate_appointment_letter' : 'send_mail_candidate_appointment_letter',

            'click .addEducationDetails': 'add_education_details',
            'click .nav_resume_tab' : 'render_resume_tab_details',
            'click .education_details_timeline_block' : 'edit_education_details',
            'click .view_employee_education_file' : 'click_view_candidate_file',
            'click .delete_employee_education_detail' : 'delete_employee_education_detail',
            'change .is_intern_check': 'change_is_intern_check',
            'click #candidate_form_back': 'click_candidate_form_back',

            'blur #candidate_profile_zipcode': 'candidate_profile_zipcode_change',
		},

        start: function() {
            var self = this;
            self.dpds = [{
	            'model': 'email.template',
	            'fields': ["id", "name"],
	            'filter': 'name',
	            'operator': 'ilike',
	            'elementId': '#candidate_offer_letter_id',
	            'event': ['keyup'],
	            'sorting_field': ["id"],
            }, {
	            'model': 'email.template',
	            'fields': ["id", "name"],
	            'filter': 'name',
	            'operator': 'ilike',
	            'elementId': '#candidate_appointment_letter_id',
	            'event': ['keyup'],
	            'sorting_field': ["id"],
            }, {
                'model': 'res.country.state',
                'fields': ["id", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#candidate_profile_state_id',
                'event': ['keyup'],
                'sorting_field': ["id"],
            }, {
                'model': 'res.country',
                'fields': ["id", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#candidate_profile_country_id',
                'event': ['keyup'],
                'sorting_field': ["id"],
            }, {
                'model': 'office.location',
                'fields': ["name", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#employee_work_location',
                'event': ['keyup'],
                'sorting_field': ["name"],
            }, {
                'model': 'office.location',
                'fields': ["name", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#employee_intern_location',
                'event': ['keyup'],
                'sorting_field': ["name"],
            }];
            self.$el.empty();
            rpc.query({
                model: 'candidate.profile',
                method: 'get_candidate_details',
                args: [{
                    'candidate_profile_id': parseInt(self.CandidateProfileId),
                    //'is_employee': self.is_employee,
                }],
                }).then(function(result) {
					if(result && result['has_access']){
                        self.candidate_tree_action_id = result['candidate_tree_action_id'];
                        var candidate_profile_data = result['candidate_profile_obj'];
                        self.data = candidate_profile_data;
                        self.CandidateProfileId = candidate_profile_data['id'];
                        $('.headerKeyAttributes').show();
                        $('.headerKeyAttributes').empty().append(QWeb.render('CandidateProfileTopBarView', {
                            data: candidate_profile_data, session: session
                        }));
                        self.$el.append(QWeb.render('candidateProfileFormView', {data: candidate_profile_data, session:session}));
                        self.render_supporting_documents();
                        self.render_offer_letter();
                        self.render_appointment_letter();
			        	self.$el.find(".date-picker").each(function() {
		                    $(this).datepicker({
		                        format: 'dd/mm/yyyy',
		                        autoclose: true,
		                        todayBtn: "linked",
		                        maxViewMode: 'years',
		                        //endDate : new Date(),
		                    });
		                });
		                ////
		                //self.country_code = candidate_profile_data['mobile_country_code'];
		                //self.alt_country_code = candidate_profile_data['alternate_mobile_country_code'];
		                if(self.country_code == ''){
		                    self.country_code = '+91';
		                }
		                if(self.alt_country_code == ''){
		                    self.alt_country_code = '+91';
		                }
		                self.$el.find('#employee_mobile').val(self.country_code+' '+self.$el.find('#employee_mobile').val() != 'undefined' ? self.$el.find('#employee_mobile').val() : '' );
		                self.$el.find('#employee_mobile').attr('mobile_pattern_code',self.country_code)
		                self.$el.find('#employee_alternate_mobile').val(self.alt_country_code+' '+self.$el.find('#employee_alternate_mobile').val() != 'undefined' ? self.$el.find('#employee_alternate_mobile').val() : '' );
		                self.$el.find('#employee_alternate_mobile').attr('mobile_pattern_code',self.alt_country_code)

		                setTimeout(function(){
                            self.$el.find('.employee_mobile_country_code').val(self.country_code);
                            self.$el.find('.employee_alt_mobile_country_code').val(self.alt_country_code);
                            //Initiating Mobile and Alternate Mobile Country Code
                            if(self.$el.find('.employee_mobile_country_code').length != 0){
                                var employee_mobile_country_code_ip = document.querySelector(".employee_mobile_country_code");
                                intlTelInput(employee_mobile_country_code_ip, {
                                    preferredCountries: ["in","us" ],
                                });
                            }
                            if(self.$el.find('.employee_alt_mobile_country_code').length != 0){
                                var employee_alt_mobile_country_code_ip = document.querySelector(".employee_alt_mobile_country_code");
                                intlTelInput(employee_alt_mobile_country_code_ip, {
                                    preferredCountries: ["in","us" ],
                                });
                            }
                            //Indian Pattern Initiated
                            var employee_mobile_ids = ['#employee_mobile','#employee_alternate_mobile'];
                            for(var index=0;index < employee_mobile_ids.length;index++){
                                if($(employee_mobile_ids[index]).attr('follow_pattern_code')){
                                    var string_1 = $(employee_mobile_ids[index]).val().replace($(employee_mobile_ids[index]).attr('mobile_pattern_code'),'').trim().slice(0,5);
                                    var string_2 = $(employee_mobile_ids[index]).val().replace($(employee_mobile_ids[index]).attr('mobile_pattern_code'),'').trim().slice(5);
                                    $(employee_mobile_ids[index]).val($(employee_mobile_ids[index]).attr('mobile_pattern_code')+' ')
                                    if(string_1 != '' && string_2 != ''){
                                        $(employee_mobile_ids[index]).val($(employee_mobile_ids[index]).val()+string_1+' '+string_2)
                                        if(index==0){
                                            $('.header_card_employee_mobile_number').text($(employee_mobile_ids[index]).val())
                                            $('.summary_employee_mobile_number').text($(employee_mobile_ids[index]).val())
                                        }
                                        if(index==1){
                                            $('.header_card_employee_alt_mobile_number').text($(employee_mobile_ids[index]).val())
                                            $('.summary_employee_alt_mobile_number').text($(employee_mobile_ids[index]).val())
                                        }
                                    }
                                }
                            }
		                }, 300);
		                ////
		            	var autocompleteOptions = {
				            autoFocus: true,
				            source: function(request, response) {
				                rpc.query({
				                    model: 'res.nationality',
				                    method: 'search_nationality_terms',
				                    args: [request.term],
				                }).then(function(result) {
				                    if(result){
				                        if(result.length > 0){
				                            self.$el.find('#employee_profile_label_nationality_id').text('Nationality');
				                            self.$el.find('#employee_profile_label_nationality_id').css('color','');
				                            response(result);
				                        }
				                        else{
				                            self.$el.find('#employee_profile_label_nationality_id').text('Invalid Nationality');
				                            self.$el.find('#employee_profile_label_nationality_id').css('color','red');
				                            self.$el.find("#employee_nationality").val(''); // removing previous id stored text
				                            response(result);
				                        }
				                    }
				                });
				            },
				            select: function(event, ui) {
				                $("#employee_nationality").val(ui.item.value); // display the selected text
				                $("#employee_nationality_value").val(ui.item.label); // save selected id to hidden input
				                return false;
				            },
				            focus: function(event, ui) {
				                if(event.keyCode == 40 || event.keyCode == 38){ //Allowing only for up and down arrow keys
				                    $("#employee_nationality").val(ui.item.value); // display the selected text
				                    $("#employee_nationality_value").val(ui.item.label); // save selected id to hidden input
				                }
				                return false;
				            },
				        };
				        self.$el.find('#employee_nationality_value').autocomplete(autocompleteOptions);
				        self.$el.find('#employee_gender').val(candidate_profile_data['gender'] || '');
				        self.$el.find('#candidate_intern_type').val(candidate_profile_data['internship_type'] || '');
				        if(self.data){
							if(self.data['is_fresher'] == true){
								self.$el.find('#fresher_check').prop('checked',true);
							}
							if(self.data['is_intern'] == true){
								self.$el.find('#intern_check').prop('checked',true);
							}
						}
				        if(self.CandidateProfileId){
							self.$el.find('.candidate_other_info_nav_item_label').show();
							self.$el.find('.candidate_offer_letter_info_nav_item_label').show();
							self.$el.find('.candidate_appointment_letter_info_nav_item_label').show();
						}
				        self.dpd_load(self.data);
				        self.$el.find('.is_intern_check').trigger('change');
				} else {
					self.do_action({
		                'type': 'ir.actions.client',
		                'tag': 'hr.xploria.candidate.profile.tree.view',
		                'target': 'current',
		                'id': self.form_action_id,
		            });
		            self.destroy();
				}
			});
        },

        toggle_menu: function() {
            var self = this;
            self.$el.find('.inner-content').toggleClass('collapsedLeftSteps');
            if(self.$el.find('.inner-content').hasClass('collapsedLeftSteps')){
                self.$el.find('.employee_mobile_tel_col').attr('style','width:19% !important;')
                self.$el.find('.employee_mobile_col').attr('style','width:81% !important;')
                self.$el.find('.employee_alt_mobile_tel_col').attr('style','width:19% !important;')
                self.$el.find('.employee_alt_mobile_col').attr('style','width:81% !important;')
                self.$el.find('.employee_agency_mobile_col').attr('style','padding-left: 0px !important;')
                self.$el.find('.employee_supervisor_mobile_col').attr('style','padding-left: 0px !important;')
                self.$el.find('.employee_hr_mobile_col').attr('style','padding-left: 0px !important;')
            } else {
                self.$el.find('.employee_mobile_tel_col').removeAttr('style')
                self.$el.find('.employee_mobile_col').removeAttr('style')
                self.$el.find('.employee_alt_mobile_tel_col').removeAttr('style')
                self.$el.find('.employee_alt_mobile_col').removeAttr('style')
                self.$el.find('.employee_agency_mobile_col').removeAttr('style')
                self.$el.find('.employee_supervisor_mobile_col').removeAttr('style')
                self.$el.find('.employee_hr_mobile_col').removeAttr('style')
            }
        },

        action_mouse_up: function(e) {
            var self = this;
            var viewportWidth = window.innerWidth;
            if (viewportWidth <= 1024) {
                if (e.target != self.$el.find('.menu-left-steps')[0] && !$(e.target).hasClass('evi-menu')) {
                    self.$el.find('.inner-content').removeClass('collapsedLeftSteps');
                }
            }
        },

        click_aside_nav: function(event){
            var self = this;
            self.$el.find('.aside-div .nav-item').removeClass('active');
            self.$el.find(event.currentTarget).closest('.nav-item').addClass('active');
            self.current_tab_class = $(event.currentTarget).closest('.nav-item').attr('class');
            var data_target_el = self.$el.find(self.$el.find(event.currentTarget).attr("data-target"))
            setTimeout(function(){
                data_target_el.find('input:not(#employeeSalaryStructureEffectiveDate):text:visible:first').focus();
            }, 300);
        },

        click_init_calendar_icon : function(event){
			if($(event.currentTarget).hasClass('salary_structure_calendar_icon')){
				$(event.currentTarget).parents('.salary_structure_block_card_header').find('input#employeeSalaryStructureEffectiveDate').focus();
				$(event.currentTarget).parents('.salary_structure_block_card_header').find('input#employeeSalaryStructureEffectiveDate').datepicker('show');
			} else {
	            $(event.currentTarget).parent('a').siblings('input').focus();
	            $(event.currentTarget).parent('a').siblings('input').datepicker('show');
            }
        },

        change_employee_alt_mobile_country_code : function(event){
			var self = this;
			self.$el.find('#employee_alternate_mobile').val(self.$el.find('#employee_alternate_mobile').val().replace(self.alt_country_code,''));
			self.alt_country_code = self.$el.find('#employee_alt_mobile_countryCode').val();
			self.$el.find('#employee_alternate_mobile').val(self.$el.find('#employee_alternate_mobile').val().trim());
			self.$el.find('#employee_alternate_mobile').val(self.$el.find('#employee_alt_mobile_countryCode').val()+' '+self.$el.find('#employee_alternate_mobile').val());
			self.$el.find('#employee_alternate_mobile').attr('mobile_pattern_code',self.alt_country_code)
			var maxLength = parseInt(self.$el.find('#employee_alt_mobile_countryCode').attr('placeholder').replaceAll(' ','').trim().length)+parseInt((self.alt_country_code).length)+1
			self.$el.find('#employee_alternate_mobile').attr('maxlength',maxLength)
		},

		change_employee_mobile_country_code : function(event){
			var self = this;
			self.$el.find('#employee_mobile').val(self.$el.find('#employee_mobile').val().replace(self.country_code,''));
			self.country_code = self.$el.find('#employee_mobile_countryCode').val();
			self.$el.find('#employee_mobile').val(self.$el.find('#employee_mobile').val().trim());
			self.$el.find('#employee_mobile').val(self.$el.find('#employee_mobile_countryCode').val()+' '+self.$el.find('#employee_mobile').val());
			self.$el.find('#employee_mobile').attr('mobile_pattern_code',self.country_code)
			var maxLength = parseInt(self.$el.find('#employee_mobile_countryCode').attr('placeholder').replaceAll(' ','').trim().length)+parseInt((self.country_code).length)+1
			self.$el.find('#employee_mobile').attr('maxlength',maxLength)
		},

		click_nextEmployeeTab: function(event){
            var self = this;
            self.$el.find('.list-leftSteps.nav-pills > .active').next('li').find('a').trigger('click');
            $('body').scrollTop(self.$el.find('.site-content').offset().top);
        },

        click_previousEmployeeTab: function(event){
            var self = this;
            self.$el.find('.list-leftSteps.nav-pills > .active').prev('li').find('a').trigger('click');
            $('body').scrollTop(self.$el.find('.site-content').offset().top);
        },

        /*CANDIDATE PROFILE BLOCK*/
        save_candidate_profile_form : function(event){
			var self = this;
            var tab_name = $(event.currentTarget).attr('tab_name');
            var error_message = '';
            var is_form_valid = true;
            self.validation_from = tab_name;
            var candidate_obj = {};
            candidate_obj['record_id'] = parseInt(self.CandidateProfileId);
            candidate_obj['candidate_profile_data'] = {};
            if(self.validation_from == 'Basic Details'){
                var basic_information_data = self.get_basic_information_data();
                if(basic_information_data['status'] == 'success'){
                    candidate_obj['candidate_profile_data'] =  $.extend(candidate_obj['candidate_profile_data'], basic_information_data['data']);
                } else {
                    is_form_valid = false;
                    error_message += basic_information_data['error_message'];
                }
            }

            if(is_form_valid == true){
				rpc.query({
                    model: 'candidate.profile',
                    method: 'save_candidate_profile_data',
                    args: [candidate_obj],
                }).then(function(result) {
					if (result['status']){
						$.toast({
                            heading: 'Success',
                            text: 'Saved Successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right',
                            loader: true,
                            hideAfter : 5000,
                            stack : 1,
                            loaderBg: '#FFB91D'
                        });
	                    self.$el.find('.candidate_other_info_nav_item_label').show();
						self.CandidateProfileId = result['candidate_id'];
						self.start();
					}
				});
            } else {
                $.toast({
                    text: '<div style="text-align:left; text-justify: inter-word;">'+error_message+'</div>',
                    heading: 'Validation Error(s) !',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right',
                    loader: true,
                    hideAfter : 5000,
                    stack : 1,
                    loaderBg: '#FFB91D'
                });
            }
		},

		get_basic_information_data: function(event){
			var self = this;
            var form_data = {};
            var return_data = {};
            var validate_form_data = true;
            var error_message = '';
            var email_regexp = new RegExp(/^([\w\.\-]+)@([\w\.\-]+)((\.(\w){2,6})+\s*?)$/);

            form_data['candidate_internal_id'] = self.data['candidate_internal_id'];
            if(self.$el.find('#employee_first_name').val())
                form_data['first_name'] = self.$el.find('#employee_first_name').val().trim();
            else
                form_data['first_name'] = self.$el.find('#employee_first_name').val();

            if(self.$el.find('#employee_middle_name').val())
                form_data['middle_name'] = self.$el.find('#employee_middle_name').val().trim();
            else
                form_data['middle_name'] = self.$el.find('#employee_middle_name').val();

            if(self.$el.find('#employee_last_name').val())
                form_data['last_name'] = self.$el.find('#employee_last_name').val().trim();
            else
                form_data['last_name'] = self.$el.find('#employee_last_name').val();

            form_data['mobile_country_code'] = self.country_code;
            form_data['mobile'] = self.$el.find('#employee_mobile').val().replace(self.country_code,'').trim().replace(' ','');
            form_data['alternate_mobile_country_code'] = self.alt_country_code;
            form_data['alternate_mobile'] = self.$el.find('#employee_alternate_mobile').val().replace(self.alt_country_code,'').trim().replace(' ','');
            form_data['gender'] = self.$el.find('#employee_gender').val();

            if(self.$el.find('#employee_personal_email').val())
               form_data['personal_email'] = self.$el.find('#employee_personal_email').val().trim();
            else
               form_data['personal_email'] = self.$el.find('#employee_personal_email').val();

            if(self.$el.find('#employee_designation').val())
               form_data['designation'] = self.$el.find('#employee_designation').val().trim();
            else
               form_data['designation'] = self.$el.find('#employee_designation').val();

           if(self.$el.find('#employee_date_of_joining').val())
               form_data['date_of_joining'] = self.$el.find('#employee_date_of_joining').val().trim();
           else
               form_data['date_of_joining'] = self.$el.find('#employee_date_of_joining').val();

           if(self.$el.find('#employee_work_location').val())
               form_data['work_location'] = self.$el.find('#employee_work_location').val().trim();
           else
               form_data['work_location'] = self.$el.find('#employee_work_location').val();

            form_data['is_fresher'] = self.$el.find('#fresher_check').prop('checked');

            form_data['is_intern'] = self.$el.find('#intern_check').prop('checked');
            form_data['intern_start_date'] = self.$el.find("#candidate_intern_start_date").val();
            form_data['intern_end_date'] = self.$el.find("#candidate_intern_end_date").val();
            form_data['internship_type'] = self.$el.find("#candidate_intern_type").val();
            form_data['intern_location'] = self.$el.find("#employee_intern_location").val();

            form_data['zipcode'] = self.$el.find('#candidate_profile_zipcode').val();
            form_data['state_id'] = self.$el.find('#candidate_profile_state_id').val();
            form_data['country_id'] = self.$el.find('#candidate_profile_country_id').val();
            form_data['city'] = self.$el.find('#candidate_profile_city').val();

            if(form_data['is_intern']){
                if(form_data['intern_start_date'].length == 0 || form_data['intern_start_date'] == ''){
                    validate_form_data = false;
                    self.$el.find('#candidate_intern_start_date').addClass('border-danger');
	                error_message += '<li>Please Enter Valid Internship Start Date </li> \n\n';
                } else {
                    self.$el.find('#candidate_intern_start_date').removeClass('border-danger');
                }
                if(form_data['intern_end_date'].length == 0 || form_data['intern_end_date'] == ''){
                    validate_form_data = false;
                    self.$el.find('#candidate_intern_end_date').addClass('border-danger');
	                error_message += '<li>Please Enter Valid Internship End Date </li> \n\n';
                } else {
                    self.$el.find('#candidate_intern_end_date').removeClass('border-danger');
                }
                if(form_data['internship_type'].length == 0 || form_data['internship_type'] == ''){
                    validate_form_data = false;
                    self.$el.find('#candidate_intern_type').addClass('border-danger');
	                error_message += '<li>Please Enter Valid Internship Type </li> \n\n';
                } else {
                    self.$el.find('#candidate_intern_type').removeClass('border-danger');
                }
                if(form_data['intern_location'].length == 0 || form_data['intern_location'] == ''){
                    validate_form_data = false;
                    self.$el.find('#employee_intern_location').addClass('border-danger');
	                error_message += '<li>Please Enter Valid Internship Location </li> \n\n';
                } else {
                    self.$el.find('#employee_intern_location').removeClass('border-danger');
                }
            }

            if (self.$el.find('#employee_nationality').val()){
                form_data['nationality_id'] = parseInt(self.$el.find('#employee_nationality').val());
            } else {
                self.$el.find('#employee_nationality_value').val('');
                self.$el.find('#employee_nationality').val('');
                form_data['nationality_id'] = parseInt(self.$el.find('#employee_nationality').val());
            }

            //Personal Validation
            if(form_data['first_name'].length < 3  || form_data['first_name'] == ''){
				validate_form_data = false;
				self.$el.find('#employee_first_name').addClass('border-danger');
	            error_message += '<li>Please Enter Valid First Name </li> \n\n';
			} else {
				self.$el.find('#employee_first_name').removeClass('border-danger');
            }
            if(form_data['middle_name']){
	            if(form_data['middle_name'].length == 0){
					validate_form_data = false;
					self.$el.find('#employee_middle_name').addClass('border-danger');
		            error_message += '<li>Please Enter Valid Middle Name </li> \n\n';
				} else {
					self.$el.find('#employee_middle_name').removeClass('border-danger');
	            }
            }
            if(form_data['last_name'].length == 0  || form_data['last_name'] == ''){
				validate_form_data = false;
				self.$el.find('#employee_last_name').addClass('border-danger');
	            error_message += '<li>Please Enter Valid Last Name </li> \n\n';
			} else {
				self.$el.find('#employee_last_name').removeClass('border-danger');
            }
            if(form_data['mobile'].length < 8){
                validate_form_data = false;
                self.$el.find('#employee_mobile').addClass('border-danger');
                error_message += '<li>Please Enter Valid Mobile Number</li> \n\n';
            } else {
				self.$el.find('#employee_mobile').removeClass('border-danger');
			}
            if(form_data['alternate_mobile']){
                if(form_data['alternate_mobile'].length < 8){
                    validate_form_data = false;
                    self.$el.find('#employee_alternate_mobile').addClass('border-danger');
                    error_message += '<li>Please Enter Valid Alternate Mobile Number</li> \n\n';
                } else {
					self.$el.find('#employee_alternate_mobile').removeClass('border-danger');
				}
            }
            if(form_data['gender'].length == 0 || form_data['gender'] == ''){
                validate_form_data = false;
                self.$el.find('#employee_gender').addClass('border-danger');
                error_message += '<li>Please Select Gender</li> \n\n';
            } else {
                self.$el.find('#employee_gender').removeClass('border-danger');
            }
            if(form_data['personal_email'].length == 0 || form_data['personal_email'] == ''){
                validate_form_data = false;
                self.$el.find('#employee_personal_email').addClass('border-danger');
                error_message += '<li>Please Enter Valid Personal Email</li> \n\n';
            } else {
				if(!email_regexp.test(form_data['personal_email'])){
					validate_form_data = false;
	                self.$el.find('#employee_personal_email').addClass('border-danger');
	                error_message += '<li>Please Enter Valid Personal Email</li> \n\n';
				} else {
                	self.$el.find('#employee_personal_email').removeClass('border-danger');
                }
            }
            if(isNaN(form_data['nationality_id'])){
                validate_form_data = false;
                self.$el.find('#employee_nationality_value').addClass('border-danger');
                error_message += '<li>Please Select Nationality</li> \n\n';
            } else {
                self.$el.find('#employee_nationality_value').removeClass('border-danger');
            }

            if(form_data['work_location'].length == 0 || form_data['work_location'] == ''){
                validate_form_data = false;
                self.$el.find('#employee_work_location').addClass('border-danger');
                error_message += '<li>Please Enter Work Location</li> \n\n';
            } else {
                self.$el.find('#employee_work_location').removeClass('border-danger');
            }
            if(form_data['designation'].length == 0 || form_data['designation'] == ''){
                validate_form_data = false;
                self.$el.find('#employee_designation').addClass('border-danger');
                error_message += '<li>Please Enter Designation</li> \n\n';
            } else {
                self.$el.find('#employee_designation').removeClass('border-danger');
            }
            if(form_data['date_of_joining'].length == 0 || form_data['date_of_joining'] == ''){
                validate_form_data = false;
                self.$el.find('#employee_date_of_joining').addClass('border-danger');
                error_message += '<li>Please Enter Date Of Joining</li> \n\n';
            } else {
                self.$el.find('#employee_date_of_joining').removeClass('border-danger');
            }

            if(validate_form_data){
                return_data['status'] = 'success';
                return_data['error_message'] = error_message;
                return_data['data'] = form_data;
                return return_data;
            } else {
                if(error_message != ''){
                    return_data['status'] = 'error';
                    return_data['error_message'] = error_message;
                    return_data['data'] = form_data;
                    return return_data;
                }
            }
		},


        /* SALARY STRUCTURE BLOCK*/

        refresh_salary_structure_password: function(event){
            var self = this;
            var userPassword = self.$el.find('#salaryStructurePassword').val();
            rpc.query({
                model: 'candidate.increment.letter.data',//'employee.salary.structure',
                method: 'get_candidate_salary_details',
                args: [{'password': userPassword, 'candidate_id': self.CandidateProfileId,'is_authentication_required':false}],
            }).then(function(result) {
                self.render_salary_structure_details(event,result);
            });
        },

        render_salary_structure_details: function(event, data){
            var self = this;
            if (data && data['increment_component_data']){
                data['increment_component_data'].forEach(function(item) {
                    var item_amount = item['amount'];
                    if(item['type_of_salary_credited'] == 'Monthly'){
                        var item_yearly_amount = item['amount']*12;
                        var thousand_sep_yearly_amount = parseFloat(item_yearly_amount).toLocaleString('en-IN', {minimumFractionDigits: 2})
                        item['yearly_amount'] = thousand_sep_yearly_amount
                    }
                    var thousand_sep_amount = parseFloat(item_amount).toLocaleString('en-IN', {minimumFractionDigits: 2})
                     item['amount'] = thousand_sep_amount
                });
            }
            self.$el.find('.salaryStructureDetailsSection').empty().append(QWeb.render("candidate_salary_structure_details_template", {data:data,session: session,show_employee_view : self.show_employee_view}));
            if(!(data && data['effective_date']))
            	self.$el.find('#employeeSalaryStructureEffectiveDate').val(self.data['date_of_joining'])
            self.$el.find("#show_employee_view").prop('checked',self.show_employee_view);
            if(self.show_employee_view){
                var monthly_total = 0.0
                var yearly_total = 0.0
                self.$el.find(".employee_salary_structure_table_body tr").each(function(){
                    if(!isNaN(parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))))
                        yearly_total += parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))
                    if(!isNaN(parseFloat($(this).find("td:eq(1) label").text().trim().replace(/,/g,''))))
                        monthly_total += parseFloat($(this).find("td:eq(1) label").text().trim().replace(/,/g,''))
                });
                self.$el.find(".employee_salary_structure_table_body").append(`<tr><td><label>Net Total</label></td><td><label style="float:right;">`+ monthly_total.toLocaleString('en-IN', {minimumFractionDigits: 2})+`</label></td><td><label style="float:right;">`+yearly_total.toLocaleString('en-IN', {minimumFractionDigits: 2})+`</label></td></tr>`);
            } else {
                var monthly_total = 0.0
                var yearly_total = 0.0
                self.$el.find(".employee_salary_structure_table_body tr").each(function(){
                    if($(this).find("td:eq(1) label").text().trim() != 'Monthly')
                        yearly_total += parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))
                    if($(this).find("td:eq(1) label").text().trim() == 'Monthly')
                        {monthly_total += parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))
                        yearly_total += ((parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,'')))*12)}
                });
                self.$el.find('.salary_structure_total_monthly').text(monthly_total.toLocaleString('en-IN', {minimumFractionDigits: 2}));
                self.$el.find('.salary_structure_total_yearly').text(yearly_total.toLocaleString('en-IN', {minimumFractionDigits: 2}));
            }
            self.$el.find('.salary_structure_block_card .date-picker').each(function(){
				$(this).datepicker({
                    format: 'dd/mm/yyyy',
                    autoclose: true,
                    todayBtn: "linked",
                    maxViewMode: 'years',
                    //endDate : new Date(),
                });
			});
        },

        validate_salary_structure_password: function(event){
			var self = this;
			var userPassword = self.$el.find('#salaryStructurePassword').val();
            if(userPassword){
                self.$el.find('#salaryStructurePassword').removeClass('border-danger');
                rpc.query({
                    model: 'candidate.increment.letter.data',
                    method: 'get_candidate_salary_details',
                    args: [{'password': userPassword, 'candidate_id': self.CandidateProfileId,'is_authentication_required':true}],
                }).then(function(result) {
                    self.render_salary_structure_details(event,result);
                });
            } else {
                self.$el.find('#salaryStructurePassword').addClass('border-danger');
            }
		},

		show_salary_structure_employee_view : function(event){
			var self = this;
			var userPassword = self.$el.find('#salaryStructurePassword').val();
			rpc.query({
                    model: 'candidate.increment.letter.data',
                    method: 'get_candidate_salary_details',
                    args: [{'password': userPassword, 'candidate_id': self.CandidateProfileId,'is_authentication_required':false}],
                }).then(function(result) {
					self.show_employee_view = $(event.currentTarget).prop('checked') ? true : false ;
                    self.render_salary_structure_details(event,result);
                });
		},

		keyup_salaryStructurePassword : function(event){
			var self = this;
			if (event.keyCode == 13) {
                self.$el.find('.validateSalaryStructurePassword').trigger('click');
            }
		},

		add_salary_structure_detail_row : function(event) {
			//This funtion would add a new row for salary components
			var self = this;
			var rowId = Math.floor(Math.random() * 26) + Date.now()
			var currentTableBody = $(event.currentTarget).parents('.salary_structure_block_card_header').find('.employee_salary_structure_table_body');
			currentTableBody.append(QWeb.render('add_employee_salary_structure_detail',{rowId : rowId}));
			self.dpds.push({
                'model': 'increment.letter.components',
                'fields': ["id", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#salary_components'+ rowId,
                'event': ['keyup'],
                'sorting_field': ["id"],
            });
            self.dpd_load(self.data);
		},

		change_employee_salary_payslip_component : function(e){
			var self = this;
			var current_notes_tag = $(e.currentTarget).attr("notes_tag");
			var rowIndex = $(e.currentTarget).closest('tr').index()+1;
//			console.log("current_notes_tag", current_notes_tag)
			var employee_salary_component = $(e.currentTarget).closest('tr').find("td select.salaryComponents");
			var is_existing_notes = [];
			rpc.query({
                model: 'increment.letter.components',
                method: 'get_of_type_salary_credited',
                args:[employee_salary_component.val()],
            }).then(function(result){
            if(result)
                $(e.currentTarget).closest('tr').find("td select#employee_salary_credit_type").val(result['payment_type'])
//            console.log(`! typeof current_notes_tag === "undefined"`, typeof current_notes_tag !== "undefined")
            if (! typeof current_notes_tag !== "undefined") {
                self.$el.find(`ul.employee_salary_structure_notes li.`+current_notes_tag).remove();
            }
            if(result['notes']){
                var notes_class_name = result['name'].toLowerCase().replaceAll(' ','_');
                $(e.currentTarget).attr('notes_tag', notes_class_name+'_notes');
                if(self.$el.find('ul.employee_salary_structure_notes').length > 0){
                    self.$el.find('ul.employee_salary_structure_notes').find('li').each(function(){
                        if($(this).hasClass(notes_class_name)){
                            is_existing_notes.push(true);
                        }
                    });
                }
//                self.$el.find(`ul.employee_salary_structure_notes li:nth-child(`+parseInt(rowIndex)+`)`).remove();
                if(is_existing_notes.length == 0){
                    self.$el.find('ul.employee_salary_structure_notes').append(`<li class="`+notes_class_name+`_notes">`+result['notes']+`</li>`)
                }
            } else {
//                self.$el.find(`ul.employee_salary_structure_notes li:nth-child(`+parseInt(rowIndex)+`)`).remove();
            }
			});
		},

		delete_employee_salary_structure : function(event){
			var self = this;
			var curr_event = $(event.currentTarget);
			var payslip_component = '';
			if($(event.currentTarget).closest('tr').find('td i').hasClass('save_editable_employee_salary_structure')){
                payslip_component = $(event.currentTarget).closest('tr').find("td select.salaryComponents :selected").text()
            } else {
                payslip_component = $(event.currentTarget).closest('tr').find("td:nth-child(1) label").text().trim()
            }
			//var payslip_component = $(event.currentTarget).closest('tr').find("td:nth-child(1) label").text().trim()
			swal({
                title: "Warning",
                  text: "Do you really want to Delete current row From Salary Structure Details ?",
                  type: "warning",
                  showCancelButton: true,
                  confirmButtonText: "Yes, Proceed!",
                  confirmButtonColor: "var(--color-primary-dft)",
                  closeOnConfirm: true,
                },
                function(isconfirm){
                if(isconfirm){
                    curr_event.closest('.employee_salary_structure_table_body_row').remove();
                    self.$el.find('ul.employee_salary_structure_notes li.'+payslip_component.toLowerCase().replaceAll(' ','_')+'_notes').remove();
                }
            });
		},

		save_editable_employee_salary_structure : function(e) {
            var self = this;
            var check_flag = true;
            var employee_salary_component = $(e.currentTarget).closest('tr').find("td select.salaryComponents");
            var employee_salary_credit_type = $(e.currentTarget).closest('tr').find("td select#employee_salary_credit_type");
            var employee_salary_amount = $(e.currentTarget).closest('tr').find("td input#employee_salary_amount");
            var fav_ele = $(e.currentTarget).closest('tr').find("td i.save_editable_employee_salary_structure");
            if (employee_salary_component.val() == ''){
                check_flag = false;
                employee_salary_component.attr('style', 'border-color:red !important;');
            } else {
                employee_salary_component.attr('style','width:100%;');
            }
            if(employee_salary_credit_type.val() == ''){
				check_flag = false;
                employee_salary_credit_type.attr('style', 'border-color:red !important;');
            } else {
                employee_salary_credit_type.attr('style','width:100%;');
            }
            if (employee_salary_amount.val() == '') {
                check_flag = false;
                employee_salary_amount.attr('style', 'border-color:red !important;');
            } else {
                employee_salary_amount.attr('style','width:100%;');
            }
            if (check_flag == true) {
				var employee_salary_component_val = $(e.currentTarget).closest('tr').find("td select.salaryComponents :selected").text()
                var employee_salary_component_ele = employee_salary_component.closest('td');
                employee_salary_component_ele.find('select#salary_components').remove();
                employee_salary_component_ele.empty().append(`<label class="salaryComponents" id="employee_salary_components" dpd_id="`+employee_salary_component.attr('id')+`" employee_salary_component_id="`+employee_salary_component.val()+`">` + employee_salary_component_val + `</label>`)
                employee_salary_credit_type.replaceWith(`<label id="employee_salary_credit_type">` + employee_salary_credit_type.val() + `</label>`)
                employee_salary_amount.replaceWith(`<label id="employee_salary_amount" style="float:right;">` + employee_salary_amount.val().toLocaleString('en-IN', {minimumFractionDigits: 2}) + `</label>`)

                fav_ele.addClass('fa-pencil-square-o');
                fav_ele.addClass('edit_employee_salary_structure');
                fav_ele.removeClass('fa-check');
                fav_ele.removeClass('save_editable_employee_salary_structure');

                if(self.show_employee_view){
	                var monthly_total = 0.0
                var yearly_total = 0.0
                self.$el.find(".employee_salary_structure_table_body tr").each(function(){
                    if(!isNaN(parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))))
                        yearly_total += parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))
                    if(!isNaN(parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))))
                        monthly_total += parseFloat($(this).find("td:eq(1) label").text().trim().replace(/,/g,''))
                });
                self.$el.find(".employee_salary_structure_table_body").append(`<tr><td><label>Net Total</label></td><td><label style="float:right;">`+monthly_total.toLocaleString('en-IN', {minimumFractionDigits: 2})+`</label></td><td><label style="float:right;">`+yearly_total.toLocaleString('en-IN', {minimumFractionDigits: 2})+`</label></td></tr>`);
	            } else {
	                var monthly_total = 0.0
	                var yearly_total = 0.0
	                self.$el.find(".employee_salary_structure_table_body tr").each(function(){
	                    if($(this).find("td:eq(1) label").text().trim() != 'Monthly')
	                        yearly_total += parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))
	                    if($(this).find("td:eq(1) label").text().trim() == 'Monthly')
	                        {monthly_total += parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))
	                        yearly_total += ((parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,'')))*12)}
	                });
	                self.$el.find('.salary_structure_total_monthly').text(monthly_total.toLocaleString('en-IN', {minimumFractionDigits: 2}));
	                self.$el.find('.salary_structure_total_yearly').text(yearly_total.toLocaleString('en-IN', {minimumFractionDigits: 2}));
	            }
            }
        },

        edit_employee_salary_structure : function(e){
			var self = this;
			var employee_salary_component = $(e.currentTarget).closest('tr').find("td:nth-child(1) label");
            var employee_salary_credit_type = $(e.currentTarget).closest('tr').find("td:nth-child(2) label");
            var employee_salary_amount = $(e.currentTarget).closest('tr').find("td:nth-child(3) label");
            var fav_ele = $(e.currentTarget).closest('tr').find("td i.edit_employee_salary_structure");
            var employee_salary_component_ele_id = employee_salary_component.attr('dpd_id');
            var employee_salary_component_text = employee_salary_component.text().trim();
            var employee_salary_component_id = employee_salary_component.attr('employee_salary_component_id');
            employee_salary_component.replaceWith(`<select class="form-select select-search salaryComponents" id="`+employee_salary_component_ele_id+`"></select>`);
            /*self.$el.find('.employee_salary_structure_table_body').find('tr.employee_salary_structure_table_body_row .salaryComponents').each(function() {
				self.dpd_load(self.data);
			});*/
			self.dpds.push({
                'model': 'increment.letter.components',
                'fields': ["id", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#'+employee_salary_component_ele_id,
                'event': ['keyup'],
                'sorting_field': ["id"],
            });
            self.dpd_load(self.data);
			var $option = $("<option selected></option>").val(parseInt(employee_salary_component_id)).text(employee_salary_component_text);
			$(e.currentTarget).closest('tr').find('#'+employee_salary_component_ele_id).append($option).trigger('change');
            employee_salary_credit_type.replaceWith(`<select placeholder="Type of Salary Credit" class="form-select" style="width: 100% !important;" id="employee_salary_credit_type" name="employee_salary_credit_type" disabled="disabled">
                    <option value="">Select</option>
                    <option value="Monthly" `+((employee_salary_credit_type.text().trim()=='Monthly') ? `selected="selected"` : ``)+`>Monthly</option>
                    <option value="Quarterly" `+((employee_salary_credit_type.text().trim()=='Quarterly') ? `selected="selected"` : ``)+`>Quarterly</option>
                    <option value="Half Yearly" `+((employee_salary_credit_type.text().trim()=='Half Yearly') ? `selected="selected"` : ``)+`>Half Yearly</option>
                    <option value="Yearly" `+((employee_salary_credit_type.text().trim()=='Yearly') ? `selected="selected"` : ``)+`>Yearly</option>
                </select>`);
            employee_salary_amount.replaceWith(`<input type="text" style="text-align:right;" id="employee_salary_amount" class="form-control" placeholder="Salary Amonunt" autocomplete="off" onkeypress="return isNumericKey(event);" value="` + employee_salary_amount.text().trim().replace(/,/g,'') + `"/>`)
            fav_ele.removeClass('edit_employee_salary_structure');
            fav_ele.removeClass('fa-pencil-square-o');
            fav_ele.addClass('fa-check');
            fav_ele.addClass('save_editable_employee_salary_structure');
		},

		save_salary_structure: function(event) {
			var self = this;
            var currentBlockELement = $(event.currentTarget).parents('.salary_structure_block_card_header')
            var save_salary_structure_data = {};
            var save_salary_components_data = [];
            var return_data = {};
            var error_message = '';
            var validate_salary_structure_data = [];
            var salary_structure_notes = [];
            save_salary_structure_data['id'] = currentBlockELement.find('input#employee_salary_structure_id').val();
            save_salary_structure_data['candidate_id'] = self.CandidateProfileId;
            save_salary_structure_data['effective_date'] = currentBlockELement.find('input#employeeSalaryStructureEffectiveDate').val();
            save_salary_structure_data['active'] = currentBlockELement.find('input#isactiveSalaryflexSwitchChecked').prop('checked');
            if(currentBlockELement.find('ul.employee_salary_structure_notes').length > 0){
				currentBlockELement.find('ul.employee_salary_structure_notes').find('li').each(function(){
					salary_structure_notes.push({'class':$(this).attr('class'),
												'value': $(this).text().trim()})
				})
			}
            save_salary_structure_data['notice'] = salary_structure_notes
            self.$el.find(".save_editable_employee_salary_structure").click();
            if (currentBlockELement.find("table#employee_salary_structure_tree_view_table  tr.employee_salary_structure_table_body_row").length > 0) {
                currentBlockELement.find('table#employee_salary_structure_tree_view_table  tr.employee_salary_structure_table_body_row').each(function() {
					var salary_structure_detail_dict = {};
                    salary_structure_detail_dict['payslip_component'] = [$(this).find('td label.salaryComponents').attr('employee_salary_component_id'),$(this).find('td label.salaryComponents').text().trim()];
                    salary_structure_detail_dict['type_of_salary_credited'] = $(this).find('td label#employee_salary_credit_type').text().trim();
                    salary_structure_detail_dict['amount'] = $(this).find('td label#employee_salary_amount').text().trim().replace(/,/g,'');
                    save_salary_components_data.push(salary_structure_detail_dict);
				});
            }
            save_salary_structure_data['increment_component_data'] = save_salary_components_data;
            var salary_structure_block_exists = self.$el.find('.employee_salary_structure_table_body_row') && self.$el.find('.employee_salary_structure_table_body_row').length != 0
            if(salary_structure_block_exists != false){
				rpc.query({
                    model: 'candidate.increment.letter.data',
                    method: 'save_candidate_salary_data',
                    args:[save_salary_structure_data],
                }).then(function(result){
					if(result){
						self.$el.find('#show_employee_view').trigger('change');
						$.toast({
                            heading: 'Success',
                            text: 'Saved Successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right',
                            loader: true,
                            stack : 1,
                            hideAfter : 5000,
                            loaderBg: '#FFB91D'
                        });
					}
				});
            } else {
                $.toast({
                    text: '<div style="text-align:left; text-justify: inter-word;">'+"Please Add atleast one row in current block to save "+'</div>',
                    heading: 'Validation Error(s) !',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right',
                    loader: true,
                    hideAfter : 5000,
                    stack : 1,
                    loaderBg: '#FFB91D'
                });
            }
		},

		/* SUPPORTING DOCUMENTS BLOCK */

		render_supporting_documents: function(event){
            var self = this;
            rpc.query({
                model: 'candidate.supporting.documents',
                method: 'get_candidate_supporting_document_details',
                args: [{'candidate_id': parseInt(self.CandidateProfileId)}],
            }).then(function(result) {
				$.each(result,function(index){
					result[index]['document_file_details'] = {
						'file_name':result[index]['document_file_name'],
						'file_size': formatBytes(result[index]['document_file_size'],2),
						'file_type': result[index]['document_file_name'].split('.').at(-1).trim(),
						'model':'candidate.supporting.documents',
						'id':parseInt(result[index]['id'])
					}
				});
                self.$el.find('.supporting_documents_card').empty().append(QWeb.render('candidate_supporting_documents_template', {'supporting_documents_data':result, session: session}))
            });
        },

		dragPreventDefault: function(event){
            var self = this;
            event.preventDefault();
            event.stopPropagation();
            if(event.type == 'drop'){
				self.change_employee_supporting_document(event, event.originalEvent.dataTransfer.files);
            }
        },

		change_employee_supporting_document : function(event,ipfiles=[]){
			var self = this;
			$(event.currentTarget).parents('.employee_supporting_documents_div').find('.employee_supporting_documents_warning').show();
            $(event.currentTarget).parents('.employee_supporting_documents_div').find(".employee_supporting_documents_warning").removeClass("text-danger");
            if(ipfiles && ipfiles.length){
                var files = ipfiles;
            } else {
                var files = $(event.currentTarget).prop('files');
            }
            var total_length = $(event.currentTarget).parents('.employee_supporting_documents_div').find('.separateDocContent').length + files.length;
            if(files && files.length == 1 && total_length == 1){
				$.each(files, function (i) {
                    var data = {};
                    var reg = /(.*?)\.(pdf|jpg|jpeg|png|doc|docx|zip|jar|7z)$/i;
                    if(files[i].name.match(reg)){
                        $(event.currentTarget).parents('.employee_supporting_documents_div').find('.employee_supporting_documents_warning').removeClass("text-danger");
                        var reader = new FileReader();
                        reader.readAsDataURL(files[i]);
                        reader.onload = function(upload) {
                            if (upload.total <= session.supporting_document_file_limit) {
                                $(event.currentTarget).parents('.employee_supporting_documents_div').find('.employeeSupportingDocumentsDocRows').show();
            					$(event.currentTarget).parents('.employee_supporting_documents_div').find(".employee_supporting_documents_warning").removeClass("text-danger");
                                data['file_name'] = files[i].name;
                                data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
                                data['file_size'] = formatBytes(files[i].size,2)//((files[i].size/1000)/1000).toFixed(2);
                                data['file'] =  upload.target.result.split(',')[1];
                                data['model'] = 'employee.supporting.documents';
                                //data['file_data_type'] = 'signed_offer_letter'
                                //$(event.currentTarget).parents('.employee_supporting_documents_div').find('#employee_supporting_documents_label').text(data['file_name']);
                                //console.log("data", data)
                                $(event.currentTarget).parents('.employee_supporting_documents_div').find('.employeeSupportingDocumentsDocRowsUL').append(QWeb.render('separateCandidateViewDocs', {'res':data,'isDelVis':true}))
                            } else {
                                $(event.currentTarget).parents('.employee_supporting_documents_div').find('.employee_supporting_documents_warning').addClass("text-danger");
                            }
                       }
                   } else {
                        $(event.currentTarget).parents('.employee_supporting_documents_div').find('.employee_supporting_documents_warning').addClass("text-danger");
                    }
                });
			} else {
                $(event.currentTarget).parents('.employee_supporting_documents_div').find('.employee_supporting_documents_warning').addClass("text-danger");
            }
		},

		click_download_supporting_document: function(event){
            var self = this;
            self.do_action({
                'type': 'ir.actions.act_url',
                'url': '/download_employee_supporting_document_data?id='+parseInt($(event.currentTarget).attr('id'))+'&is_candidate=true',
                'nodestroy': true,
                'target': 'current',
                //'form16_ids': ids,
            });
        },

		save_supporting_documents: function(event){
			var self = this;
            var currentBlockELement = $(event.currentTarget).parents('.salary_structure_block_card_header')
            var supporting_documents_data = [];
            var error_message = '';
//            var validate_supporting_documents_data = [];
           	self.$el.find(".save_editable_employee_supporting_document").click();
           	//edit_employee_supporting_document
			if (self.$el.find("table#supporting_documents_tree_view_table  tr.employee_supporting_documents_table_body_row").length > 0) {  // .filter(':has(.edit_employee_supporting_document)')
                self.$el.find('table#supporting_documents_tree_view_table  tr.employee_supporting_documents_table_body_row').each(function() {  // .filter(':has(.edit_employee_supporting_document)')
                    var supporting_document_dict = {};
                    supporting_document_dict['id'] = $(this).find('td input#employee_supporting_document_id').val();
                    supporting_document_dict['candidate_id'] = parseInt(self.CandidateProfileId);
                    supporting_document_dict['document_type_id'] = parseInt($(this).find('td label#document_type').attr('employee_document_type_id'));
                    if($(this).find('td .employeeSupportingDocumentsDocRows .DocContent_doc').attr('data'))
                        supporting_document_dict['document_file'] = $(this).find('td .employeeSupportingDocumentsDocRows .DocContent_doc').attr('data');
                    supporting_document_dict['document_file_name'] = $(this).find('td .employeeSupportingDocumentsDocRows .DocContent_doc').attr('file_name');
                    supporting_documents_data.push(supporting_document_dict)
				});
            }
            if(supporting_documents_data.length == 0){
				supporting_documents_data.push({'clear_data':true, 'candidate_id':parseInt(self.CandidateProfileId)})
			}
			//var supporting_documents_block_exists = self.$el.find('.employee_supporting_documents_table_body_row') && self.$el.find('.employee_supporting_documents_table_body_row').length != 0
//            if(validate_supporting_documents_data.length == 0){ //supporting_documents_block_exists != false &&
				rpc.query({
                    model: 'candidate.supporting.documents',
                    method: 'save_supporting_document_data',
                    args:[supporting_documents_data],
                }).then(function(result){
					if(result['status']){
						$.toast({
                            heading: 'Success',
                            text: 'Saved Successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right',
                            loader: true,
                            stack : 1,
                            hideAfter : 5000,
                            loaderBg: '#FFB91D'
                        });
                        self.render_supporting_documents();
					} else {
						$.toast({
                            heading: 'Warning',
                            text: result['error_message'],
                            showHideTransition: 'slide',
                            icon: 'error',
                            position: 'top-right',
                            loader: true,
                            stack : 1,
                            hideAfter : 5000,
                            loaderBg: '#FFB91D'
                        });
					}
				});
//            } else {
//                $.toast({
//                    text: '<div style="text-align:left; text-justify: inter-word;">'+"Please Select Document Type / Upload Document to Save "+'</div>',
//                    heading: 'Validation Error(s) !',
//                    showHideTransition: 'slide',
//                    icon: 'error',
//                    position: 'top-right',
//                    loader: true,
//                    hideAfter : 5000,
//                    stack : 1,
//                    loaderBg: '#FFB91D'
//                });
//            }
		},

		click_delete_candidate_file: function(event){
			$(event.currentTarget).parents('.separateDocContent').remove();
			$('.employee_SignedOfferLetter_warning').removeClass("text-danger");
        },

		edit_employee_supporting_document : function(e){
			var self = this;
			var employee_document_type = $(e.currentTarget).closest('tr').find("td:nth-child(1) label");
			var fav_ele = $(e.currentTarget).closest('tr').find("td i.edit_employee_supporting_document");
            var employee_document_type_ele_id = employee_document_type.attr('dpd_id');
            var employee_document_type_text = employee_document_type.text().trim();
            var employee_document_type_id = employee_document_type.attr('employee_document_type_id');
            employee_document_type.replaceWith(`<select class="form-select select-search documentType" id="`+employee_document_type_ele_id+`"></select>`);
            self.dpds.push({
                'model': 'document.type',
                'fields': ["id", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#'+employee_document_type_ele_id,
                'event': ['keyup'],
                'sorting_field': ["id"],
            });
            self.dpd_load(self.data);
			var $option = $("<option selected></option>").val(parseInt(employee_document_type_id)).text(employee_document_type_text);
			$(e.currentTarget).closest('tr').find('#'+employee_document_type_ele_id).append($option).trigger('change');
			$(e.currentTarget).closest('tr').find('td div.uploadDocGroup').show();
			fav_ele.removeClass('edit_employee_supporting_document');
            fav_ele.removeClass('fa-pencil-square-o');
            fav_ele.addClass('fa-check');
            fav_ele.addClass('save_editable_employee_supporting_document');
		},

		save_editable_employee_supporting_document: function(e){
			var self = this;
            var check_flag = true;
            var employee_document_type = $(e.currentTarget).closest('tr').find("td select.documentType");
            var employee_document = $(e.currentTarget).closest('tr').find('td .employeeSupportingDocumentsDocRows .DocContent_doc').attr('data');
            var employee_document_name = $(e.currentTarget).closest('tr').find('td .employeeSupportingDocumentsDocRows .DocContent_doc').attr('file_name');
            var fav_ele = $(e.currentTarget).closest('tr').find("td i.save_editable_employee_supporting_document");

			if (employee_document_type.val() == ''){
                check_flag = false;
                $(e.currentTarget).closest('tr').find('div.documentTypeSelect span.select9-selection').attr('style', 'border-color:red !important;');
            } else {
                $(e.currentTarget).closest('tr').find('div.documentTypeSelect span.select9-selection').attr('style','width:100%;');
            }
            if(employee_document_name === undefined){
				check_flag = false;
				$(e.currentTarget).closest('tr').find("td div.employee_supporting_documents_div #employee_supporting_documents_label").attr('style', 'border-color:red !important;');
			} else {
				$(e.currentTarget).closest('tr').find('td div.employee_supporting_documents_div #employee_supporting_documents_label').attr('style','width:100%;');
			}
			if (check_flag == true) {
				var employee_document_type_val = $(e.currentTarget).closest('tr').find("td select.documentType :selected").text()
                var employee_document_type_ele = employee_document_type.closest('td');
                employee_document_type_ele.find('select.documentType').remove();
                employee_document_type_ele.empty().append(`<input type="hidden" id="employee_supporting_document_id" name="employee_supporting_document_id" value=""/><label class="documentType" id="document_type" dpd_id="`+employee_document_type.attr('id')+`" employee_document_type_id="`+employee_document_type.val()+`">` + employee_document_type_val + `</label>`)
                $(e.currentTarget).closest('tr').find('td div.uploadDocGroup').hide();
                fav_ele.addClass('fa-pencil-square-o');
                fav_ele.addClass('edit_employee_supporting_document');
                fav_ele.removeClass('fa-check');
                fav_ele.removeClass('save_editable_employee_supporting_document');
            }
		},

        change_employee_supporting_document_type : function(event){
			var self = this;
			var document_type = $(event.currentTarget).closest('tr').find("td select.documentType :selected").text().trim();
			if(document_type != '' && document_type != 'Select'){
				$(event.currentTarget).closest('tr').find('input#employee_supporting_documents').removeAttr('disabled');
			}
		},

        delete_supporting_documents_row : function(event){
			var self = this;
			var curr_event = $(event.currentTarget)
			var document_type = '';
			if($(event.currentTarget).closest('tr').find('td i').hasClass('save_editable_employee_supporting_document')){
                document_type = $(event.currentTarget).closest('tr').find("td select.documentType :selected").text().trim();
            } else {
                document_type = $(event.currentTarget).closest('tr').find("td:nth-child(1) label").text().trim();
            }
            document_type = (document_type != '' && document_type != 'Select')  ? document_type : 'Current Row';
			swal({
                title: "Warning",
                  text: "Do you really want to Delete "+ document_type +" From Supporting Documents ?",
                  type: "warning",
                  showCancelButton: true,
                  confirmButtonText: "Yes, Proceed!",
                  confirmButtonColor: "var(--color-primary-dft)",
                  closeOnConfirm: true,
                },
                function(isconfirm){
                if(isconfirm){
                    curr_event.closest('.employee_supporting_documents_table_body_row').remove();
                }
            });
		},

		add_supporting_documents_row : function(event){
			//This funtion would add a new row for Supporting Documents
			var self = this;
			var rowId = Math.floor(Math.random() * 26) + Date.now()
			var currentTableBody = $(event.currentTarget).parents('.supporting_documents_card_header').find('.employee_supporting_documents_table_body');
			currentTableBody.append(QWeb.render('add_candidate_supporting_documents_detail',{rowId : rowId,session:session}));
			self.dpds.push({
                'model': 'document.type',
                'fields': ["id", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#document_type'+ rowId,
                'event': ['keyup'],
                'sorting_field': ["id"],
            });
            self.dpd_load(self.data);
		},

		convert_candidate_into_employee : function(){
			var self = this;
			rpc.query({
                    model: 'candidate.profile',
                    method: 'check_signed_offer_letter_uploaded',
                    args: [{'candidate_id':parseInt(self.CandidateProfileId)}],
                }).then(function(result) {
					if(result){
						self.convert_candidate_into_employee_popup();
					} else {
						$.toast({
	                        heading: 'Warning',
	                        text: 'Please Upload Signed Offer and Appointment Letter Document to convert Candidate into Employee',
	                        showHideTransition: 'slide',
	                        icon: 'error',
	                        position: 'top-right',
	                        loader: true,
	                        stack : 1,
	                        hideAfter : 5000,
	                        loaderBg: '#FFB91D'
	                    });
					 }
			});
		},

		convert_candidate_into_employee_popup : function() {
            var self = this;
            self.quick_invite_country_code = '+91';
            self.$el.find('#modalInviteProfile input:not(#is_employee_manager):not(#is_personal_credential_candidate_show):not(#InviteProfileFreshercheck)').attr('style','width:100% !important;');
            self.$el.find('#modalInviteProfile input.employee_invite_type').removeAttr('style');
            self.$el.find('#modalInviteProfile #InviteProfileEmail').removeClass('border-danger');
            self.$el.find('#employee_invite_single').prop('checked',true);
            self.$el.find(".InviteProfileFirstNameWarning").hide();
            self.$el.find(".InviteProfileEmailWarning").hide();
            self.$el.find(".InviteProfileLastNameWarning").hide();
            self.$el.find('#is_personal_credential_candidate_show').prop('checked',true);
            self.$el.find('#is_personal_credential_candidate_show').trigger('change');
            self.$el.find('#modalInviteProfile input').val('');
            self.$el.find('#modalInviteProfile').modal('show');

            if(self.data){
				if(self.data['first_name']){
					self.$el.find('#modalInviteProfile #InviteProfileFirstName').val(self.data['first_name']);
				}
				if(self.data['last_name']){
					self.$el.find('#modalInviteProfile #InviteProfileLastName').val(self.data['last_name']);
				}
				if(self.data['mobile']){
					self.$el.find('#modalInviteProfile #InviteProfileMobile').val(self.data['mobile']);
				}
				if(self.data['date_of_joining']){
					self.$el.find('#modalInviteProfile #InviteProfileJoiningDate').val(self.data['date_of_joining']);
				}
				if(self.data['designation']){
					self.$el.find('#modalInviteProfile #InviteProfileDesignation').val(self.data['designation']);
				}
				if(self.data['personal_email']){
					self.$el.find('#modalInviteProfile #InviteProfilePersonalEmail').val(self.data['personal_email']);
				}
				if(self.data['is_fresher']){
					self.$el.find('#modalInviteProfile #InviteProfileFreshercheck').prop('checked',true);
				}
			}
            //Invite Mobile Country Code Initiated
            self.$el.find('.employee_invite_mobile_countrycode_div').empty().append(`<input tabindex="-1" type="tel" class="form-control employee_invite_mobile_countrycode" autocomplete="password" id="employee_invite_mobile_country_code" style="height : 50px !important;"/>`)
            self.$el.find('.employee_invite_mobile_countrycode').val('+91');
            if(self.$el.find('.employee_invite_mobile_countrycode').length != 0){
                var employee_invite_mobile_country_code_ip = document.querySelector(".employee_invite_mobile_countrycode");
                intlTelInput(employee_invite_mobile_country_code_ip, {
                    preferredCountries: ["in","us" ],
                });
            }
            self.change_employee_invite_mobile_countrycode();
            self.$el.find(".date-picker").each(function() {
                $(this).datepicker({
                    format: "dd/mm/yyyy",
                    autoclose: true,
                    todayBtn: "linked",
                    //startDate: new Date(),
                });
            });

            self.dpds = [{
                'model': 'employee.type',
                'fields': ["id", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#employeeTypeId',
                'event': ['keyup'],
                'sorting_field': ["name"],
            }]
            self.dpd_load(self.data);
        },

        change_employee_invite_mobile_countrycode: function(event){
            var self = this;
            self.$el.find('#InviteProfileMobile').val(self.$el.find('#InviteProfileMobile').val().replace(self.quick_invite_country_code,''));
            self.quick_invite_country_code = self.$el.find('#employee_invite_mobile_country_code').val();
            self.$el.find('#InviteProfileMobile').val(self.$el.find('#InviteProfileMobile').val().trim());
            self.$el.find('#InviteProfileMobile').val(self.$el.find('#employee_invite_mobile_country_code').val()+' '+self.$el.find('#InviteProfileMobile').val());
            self.$el.find('#InviteProfileMobile').attr('mobile_pattern_code',self.quick_invite_country_code)
            var maxLength = parseInt(self.$el.find('#employee_invite_mobile_country_code').attr('placeholder').replaceAll(' ','').trim().length)+parseInt((self.quick_invite_country_code).length)+1
            self.$el.find('#InviteProfileMobile').attr('maxlength',maxLength)
        },

        check_personal_credential_show : function(event){
			var self = this;
			if($(event.currentTarget).prop('checked')){
				self.$el.find('.candidateEmailCrendentialsDiv').show();
			} else {
				self.$el.find('.candidateEmailCrendentialsDiv').hide();
			}
		},

		save_candidate_and_invite_profile : function(event) {
            var self = this;
            var InviteModalEle = self.$el.find('#modalInviteProfile');
            var invite_profile_data = {};
            var validate_invite_profile = true;
            var email_regexp = new RegExp(/^([\w\.\-]+)@([\w\.\-]+)((\.(\w){2,6})+\s*?)$/);
            var name_regexp = new RegExp(/^[A-Za-z][A-Za-z\s]*$/) ///^[a-zA-Z\s][a-zA-Z0-9-.\s ]*$/);

            invite_profile_data['first_name'] = InviteModalEle.find('#InviteProfileFirstName').val().trim();
            invite_profile_data['last_name'] = InviteModalEle.find('#InviteProfileLastName').val().trim();
            invite_profile_data['email'] = InviteModalEle.find('#InviteProfileEmail').val().trim();
            invite_profile_data['mobile_country_code'] = InviteModalEle.find('.employee_invite_mobile_countrycode').val();
            invite_profile_data['mobile'] = InviteModalEle.find('#InviteProfileMobile').val().trim().replace(self.quick_invite_country_code,'').trim().replace(' ','');
            invite_profile_data['date_of_joining'] = InviteModalEle.find('#InviteProfileJoiningDate').val().trim();
            invite_profile_data['designation'] = InviteModalEle.find('#InviteProfileDesignation').val().trim();
            invite_profile_data['is_fresher'] = InviteModalEle.find('#InviteProfileFreshercheck').prop('checked');

            if(self.data){
				if(self.data['work_location']){
					invite_profile_data['work_location'] = self.data['work_location'];
				}
				if(self.data['personal_email']){
					invite_profile_data['personal_email'] = self.data['personal_email'];
				}
				if(self.data['gender']){
					invite_profile_data['gender'] = self.data['gender'];
				}
				if(self.data['alternate_mobile']){
					invite_profile_data['alternate_mobile'] = self.data['alternate_mobile'];
				}
				if(self.data['nationality_id']){
					invite_profile_data['nationality_id'] = self.data['nationality_id'][0];
				}
				if(self.data['middle_name']){
					invite_profile_data['middle_name'] = self.data['middle_name'];
				}
			}
            invite_profile_data['is_candidate'] = true;
            invite_profile_data['candidate_id'] = parseInt(self.CandidateProfileId);

            if(InviteModalEle.find('.candidateEmailCrendentialsDiv').attr('style') == ''){
				invite_profile_data['personal_email'] = InviteModalEle.find('#InviteProfilePersonalEmail').val().trim();
				invite_profile_data['xploria_mail_password'] = InviteModalEle.find('#oneDotComPassword').val().trim();

				if(invite_profile_data['personal_email'] == ''){
	                validate_invite_profile = false;
	                InviteModalEle.find('#InviteProfilePersonalEmail').attr('style','border-color:red !important;')
	            } else {
	                if(!email_regexp.test(invite_profile_data['personal_email'])){
	                    validate_invite_profile = false;
	                    InviteModalEle.find('#InviteProfilePersonalEmail').attr('style','border-color:red !important;')
	                    self.$el.find('.InviteProfilePersonalEmailWarning').show();
	                } else {
	                    InviteModalEle.find('#InviteProfilePersonalEmail').attr('style','width:100% !important;')
	                    self.$el.find('.InviteProfilePersonalEmailWarning').hide();
	                }
	            }
	            if(invite_profile_data['xploria_mail_password'] == ''){
	                validate_invite_profile = false;
	                InviteModalEle.find('#oneDotComPassword').attr('style','border-color:red !important;')
	            } else {
	                InviteModalEle.find('#oneDotComPassword').attr('style','width:100% !important;')
	            }
			}
			if (InviteModalEle.find('#employeeTypeId').val()){
                invite_profile_data['employee_type_id'] = parseInt(InviteModalEle.find('#employeeTypeId').val());
                InviteModalEle.find('div.quick_invite_employee_type_div > div > span > span.selection > span').attr('style','width:100% !important;');
            } else {
				InviteModalEle.find('div.quick_invite_employee_type_div > div > span > span.selection > span').attr('style','border-color:red !important;');
                validate_invite_profile = false;
			}
            if(invite_profile_data['first_name'] == '' || invite_profile_data['first_name'].length ==0 ){
                validate_invite_profile = false;
                InviteModalEle.find('#InviteProfileFirstName').attr('style','border-color:red !important;')
            } else {
                if(!name_regexp.test(invite_profile_data['first_name'])){
                    validate_invite_profile = false;
                    InviteModalEle.find('#InviteProfileFirstName').attr('style','border-color:red !important;')
                    self.$el.find('.InviteProfileFirstNameWarning').show();
                } else {
                   InviteModalEle.find('#InviteProfileFirstName').attr('style','width:100% !important;')
                    self.$el.find('.InviteProfileFirstNameWarning').hide();
                }
            }
            if(invite_profile_data['email'] == ''){
                validate_invite_profile = false;
                InviteModalEle.find('#InviteProfileEmail').attr('style','border-color:red !important;')
            } else {
                if(!email_regexp.test(invite_profile_data['email'])){
                    validate_invite_profile = false;
                    InviteModalEle.find('#InviteProfileEmail').attr('style','border-color:red !important;')
                    self.$el.find('.InviteProfileEmailWarning').show();
                } else {
                    InviteModalEle.find('#InviteProfileEmail').attr('style','width:100% !important;')
                    self.$el.find('.InviteProfileEmailWarning').hide();
                }
            }
            if(invite_profile_data['date_of_joining'] == '' ){
                validate_invite_profile = false;
                InviteModalEle.find('#InviteProfileJoiningDate').attr('style','border-color:red !important;')
            } else {
                InviteModalEle.find('#InviteProfileJoiningDate').attr('style','width:100% !important;')
            }

            if(invite_profile_data['last_name'] == '' || invite_profile_data['last_name'].length ==0 ){
                validate_invite_profile = false;
                InviteModalEle.find('#InviteProfileLastName').attr('style','border-color:red !important;')
            } else {
                if(!name_regexp.test(invite_profile_data['last_name'])){
                    validate_invite_profile = false;
                    InviteModalEle.find('#InviteProfileLastName').attr('style','border-color:red !important;')
                    self.$el.find('.InviteProfileLastNameWarning').show();
                } else {
                   InviteModalEle.find('#InviteProfileLastName').attr('style','width:100% !important;')
                    self.$el.find('.InviteProfilelastNameWarning').hide();
                }
            }
            if(invite_profile_data['mobile'] == '' || invite_profile_data['mobile'].length < 8){
                validate_invite_profile = false;
                InviteModalEle.find('#InviteProfileMobile').attr('style','border-color:red !important;')
            } else {
                InviteModalEle.find('#InviteProfileMobile').attr('style','width:100% !important;')
            }
            if(invite_profile_data['designation'] == '' ){
                validate_invite_profile = false;
                InviteModalEle.find('#InviteProfileDesignation').attr('style','border-color:red !important;')
            } else {
                InviteModalEle.find('#InviteProfileDesignation').attr('style','width:100% !important;')
            }

            if(validate_invite_profile){
                //framework.blockUI();
                //console.log('invite_profile_data',invite_profile_data)
                rpc.query({
                    model: 'employee.profile',
                    method: 'invite_employee_profile',
                    args: [invite_profile_data],
                }).then(function(result) {
                    //framework.unblockUI();
                    if (result['status'] == true) {
                        self.$el.find('#modalInviteProfile').modal('hide');
                        $.toast({
                            heading: 'Success',
                            text: 'Invited Successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right',
                            loader: true,
                            stack : 1,
                            hideAfter : 5000,
                            loaderBg: '#FFB91D'
                        });
                        //self.start();
                        self.do_action({
			                'type': 'ir.actions.client',
			                'tag': 'hr.xploria.temporary.candidate.profile.tree.view',
			                'target': 'current',
			                'id': self.form_action_id,
			            });
			            self.destroy();
                    } else {
                        $.toast({
                            heading: 'Warning',
                            text: result['comment'],
                            showHideTransition: 'slide',
                            icon: 'error',
                            position: 'top-right',
                            loader: true,
                            stack : 1,
                            hideAfter : 5000,
                            loaderBg: '#FFB91D'
                        });
                    }
                });
            }
        },

        render_offer_letter: function(event){
			var self = this;
			rpc.query({
                model: 'candidate.offer.letter',
                method: 'get_candidate_offer_letter_details',
                args: [{'candidate_id':parseInt(self.CandidateProfileId)}],
            }).then(function(result) {
				self.$el.find('.employee_offer_letter_table_body').empty().append(QWeb.render('offer_letter_table_rows', {offerLetterData : result ,session:session}));
			});
		},

		render_appointment_letter: function(event){
			var self = this;
			rpc.query({
                model: 'candidate.appointment.letter',
                method: 'get_candidate_appointment_letter_details',
                args: [{'candidate_id':parseInt(self.CandidateProfileId)}],
            }).then(function(result) {
				self.$el.find('.employee_appointment_letter_table_body').empty().append(QWeb.render('appointment_letter_table_rows', {appointmentLetterData : result ,session:session}));
			});
		},

        generate_offer_letter: function(event){
			var self = this;
			var candidate_id = parseInt(self.CandidateProfileId);
            var offer_letter_id = parseInt(self.$el.find('#candidate_offer_letter_id').val())
            if(candidate_id && offer_letter_id){
				rpc.query({
                    model: 'candidate.offer.letter',
                    method: 'generate_candidate_offer_letter',
                    args: [offer_letter_id,candidate_id],
                }).then(function(result) {
					if(result){
						self.render_offer_letter();
					} else {
						$.toast({
		                    heading: 'Warning',
		                    text: 'Salary Details are required to generate Offer Letter for the Candidate',
		                    showHideTransition: 'slide',
		                    icon: 'error',
		                    position: 'top-right',
		                    loader: true,
		                    stack : 1,
		                    hideAfter : 5000,
		                    loaderBg: '#FFB91D'
		                });
					}
				});
			} else {
				$.toast({
                    heading: 'Warning',
                    text: 'Please Select Offer Letter to Generate',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right',
                    loader: true,
                    stack : 1,
                    hideAfter : 5000,
                    loaderBg: '#FFB91D'
                });
			}
		},

		generate_appointment_letter: function(event){
			var self = this;
			var candidate_id = parseInt(self.CandidateProfileId);
            var appointment_letter_id = parseInt(self.$el.find('#candidate_appointment_letter_id').val())
            if(candidate_id && appointment_letter_id){
				rpc.query({
                    model: 'candidate.appointment.letter',
                    method: 'generate_candidate_appointment_letter',
                    args: [appointment_letter_id,candidate_id],
                }).then(function(result) {
					if(result){
						self.render_appointment_letter();
					} else {
						$.toast({
		                    heading: 'Warning',
		                    text: 'Salary Details are required to generate Appointment Letter for the Candidate',
		                    showHideTransition: 'slide',
		                    icon: 'error',
		                    position: 'top-right',
		                    loader: true,
		                    stack : 1,
		                    hideAfter : 5000,
		                    loaderBg: '#FFB91D'
		                });
					}
				});
			} else {
				$.toast({
                    heading: 'Warning',
                    text: 'Please Select Appointment Letter to Generate',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right',
                    loader: true,
                    stack : 1,
                    hideAfter : 5000,
                    loaderBg: '#FFB91D'
                });
			}
		},

        download_offer_letter: function(event){
            var self = this;
            var offer_letter_id = $(event.currentTarget).attr('data_id')
            self.do_action({
                'type': 'ir.actions.act_url',
                'url': '/download_offer_letter?id='+parseInt(offer_letter_id),
                'nodestroy': true,
                'target': 'current',
                'id': parseInt(offer_letter_id),
            });
        },

        download_appointment_letter: function(event){
            var self = this;
            var appointment_letter_id = $(event.currentTarget).attr('data_id')
            self.do_action({
                'type': 'ir.actions.act_url',
                'url': '/download_appointment_letter?id='+parseInt(appointment_letter_id),
                'nodestroy': true,
                'target': 'current',
                'id': parseInt(appointment_letter_id),
            });
        },

        send_mail_candidate_appointment_letter: function(event){
            var self = this;
            var personal_email = (self.data && self.data['personal_email']) ? self.data['personal_email'] : '';
            self.do_action({
                type: 'ir.actions.client',
                tag: "send.appointment.email.candidate.template",
                name: 'Send Appointment Letter',
                target: 'new',
                email_to: personal_email,
                CandidateProfileId: parseInt(self.CandidateProfileId),
                record_id : parseInt($(event.currentTarget).attr('data_id')),
                employeeName : self.data && self.data['first_name'] ? self.data['first_name'] : false,
                recordType: 'candidate',
                ttype: 'appointment'
            }).then(function(res){
                $(".o_technical_modal.show").addClass("send_email_modal");
                $(".send_email_modal").find(".modal-dialog").attr('style','max-width:70% !important')
            });
        },

        send_mail_candidate_offer_letter: function(event){
            var self = this;
            var personal_email = (self.data && self.data['personal_email']) ? self.data['personal_email'] : '';
            self.do_action({
                type: 'ir.actions.client',
                tag: "send.offer.email.candidate.template",
                name: 'Send Offer Letter',
                target: 'new',
                email_to: personal_email,
                CandidateProfileId: parseInt(self.CandidateProfileId),
                record_id : parseInt($(event.currentTarget).attr('data_id')),
                employeeName : self.data && self.data['first_name'] ? self.data['first_name'] : false,
                recordType: 'candidate',
                ttype: 'offer'
            }).then(function(res){
                $(".o_technical_modal.show").addClass("send_email_modal");
                $(".send_email_modal").find(".modal-dialog").attr('style','max-width:70% !important')
            });
        },

        add_education_details : function(event){
			var self = this;
			self.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.temporary.candidate.education.details',
                name: 'Upload Education Details',
                target: 'new',
                employeeId: self.CandidateProfileId,
                data: {},
            },{'on_close':function(e){
				rpc.query({
	                model: 'candidate.education.details',
	                method: 'read_education_data',
	                args: [{'candidate_id': parseInt(self.CandidateProfileId)}],
	            }).then(function(result) {
					self.education_details_data = result;
					self.render_education_details(result);
	            });
			}}).then(function(){
                $(".o_technical_modal.show").addClass("graduation_modal");
                $(".graduation_modal").find(".o_action").removeClass("o_action");
              });
		},

		render_resume_tab_details : function(event){
			var self = this;
			rpc.query({
                model: 'candidate.education.details',
                method: 'read_education_data',
                args: [{'candidate_id': parseInt(self.CandidateProfileId)}],
            }).then(function(result) {
				self.education_details_data = result;
				self.render_education_details(result);
            });
		},

		edit_education_details : function(event){
			var self = this;
			var education_data = {};
			education_data['id'] = $(event.currentTarget).attr('education_id');
			education_data['candidate_id'] = self.CandidateProfileId;
			education_data['degree'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('degree');
			education_data['specialization'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('specialization');
			education_data['education_type'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('education_type');
			education_data['marks_obtained'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('marks_obtained');
			education_data['institute_name'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('institute_name');
			education_data['university_name'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('university_name');
			education_data['from_date'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('from_date');
			education_data['to_date'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('to_date');
			education_data['year_of_passing'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('year_of_passing');

			//education_data['education_document_file'] = self.$el.find('.EmployeeEducationUploadedFileDetails_'+education_data['id']).attr('education_document_file');
			education_data['education_document_file_name'] = self.$el.find('.EmployeeEducationUploadedFileDetails_'+education_data['id']).attr('education_document_file_name');
			education_data['education_document_file_size'] = self.$el.find('.EmployeeEducationUploadedFileDetails_'+education_data['id']).attr('education_document_file_size');
			//console.log('Inside Edit = ',education_data)
			education_data['education_certificate_file_name'] = self.$el.find('.EmployeeEducationUploadedCertFileDetails_'+education_data['id']).attr('education_certificate_file_name');
			education_data['education_certificate_file_size'] = self.$el.find('.EmployeeEducationUploadedCertFileDetails_'+education_data['id']).attr('education_certificate_file_size');
			self.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.temporary.candidate.education.details',
                name: 'Edit Education Details',
                target: 'new',
                employeeId: self.CandidateProfileId,
                data: education_data,
            },{'on_close':function(e){
				rpc.query({
	                model: 'candidate.education.details',
	                method: 'read_education_data',
	                args: [{'candidate_id': parseInt(self.CandidateProfileId)}],
	            }).then(function(result) {
					self.education_details_data = result;
					self.render_education_details(result);
	            });
			}}).then(function(){
                $(".o_technical_modal.show").addClass("graduation_modal");
                $(".graduation_modal").find(".o_action").removeClass("o_action");
            });
		},

		delete_employee_education_detail : function(event){
			var self = this;
			var education_record_id = $(event.currentTarget).attr('education_id');
			var education_type = $(event.currentTarget).attr('education_type');
			swal({
		   		title: "Warning",
				  text: "Do you really want to Delete "+education_type+" Education Details?",
				  type: "warning",
				  showCancelButton: true,
				  confirmButtonText: "Yes, Proceed!",
                  confirmButtonColor: "var(--color-primary-dft)",
				  closeOnConfirm: true,
				},
				function(isconfirm){
				if(isconfirm){
		            var edu_data = {
		                'education_details_id': parseInt(education_record_id),
		                'candidate_id': parseInt(self.CandidateProfileId)
		            };
		            rpc.query({
		                model: 'candidate.education.details',
		                method: 'delete_education_details',
		                args: [edu_data],
		            }).then(function(result) {
						self.education_details_data = result;
		                self.render_education_details(result);
		            });
        		}
			});
		},

		change_is_intern_check: function(event){
			var self = this;
			if(self.$el.find('#intern_check').prop('checked')){
			    self.$el.find(".intern_related_data").show();
			} else {
			    self.$el.find(".intern_related_data").hide();
			}
	    },

	    click_candidate_form_back: function(event){
			var self = this;
			self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.temporary.candidate.profile.tree.view',
                'target': 'current',
                'id': self.candidate_tree_action_id,
            });
            self.destroy();
	    },

	    candidate_profile_zipcode_change: function() {
            var self = this;
            if(self.$el.find('#candidate_profile_zipcode').val()){
                $.ajax({
                    type: 'POST',
                    url: "https://maps.googleapis.com/maps/api/geocode/json?address=" + self.$el.find('#candidate_profile_zipcode').val() + "&key=AIzaSyCHuFKgLi0e8J1nLhGlS_SKgBgZrJjeOpw",
                    success: function(resultData) {
                        if(resultData['results'].length>0){
                        resultData['results'][0]['address_components'].forEach((element) => {
                            if ($.inArray('locality', element['types']) === 0)
                                self.$el.find('#candidate_profile_city').val(element['long_name']);
                            if ($.inArray('country', element['types']) === 0)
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
                                        self.$el.find('#candidate_profile_country_id').append($newOption).trigger('change');
                                    }
                                });
                            if ($.inArray('administrative_area_level_1', element['types']) === 0)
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
                                        self.$el.find('#candidate_profile_state_id').append($newOption).trigger('change');
                                    }
                                });
                        });
                        }
                    },
                    error: function() {
                        console.log("Error in Geolocation API");
                    }
                });
            } else {
                self.$el.find('#candidate_profile_city').val('');
                self.$el.find('#candidate_profile_state_id').val(null).trigger('change');
                self.$el.find('#candidate_profile_country_id').val(null).trigger('change');
            }
        },

		render_education_details: function(data){
			var self = this;
			self.$el.find('.education_timeline_div').empty();
			if(data.length > 0){
				self.$el.find('.education_timeline_div').append(QWeb.render("employee_education_timeline_template", {
                	education_details:data, session: session
            	}))
			} else {
				self.$el.find('.education_timeline_div').append(QWeb.render('NoDataTemplate'));
			}
			if (session.is_admin == false) {
                if (self.employee_profile_status != 'Initiated') {
                    self.$el.find('.education_div_row .education_timeline_div').find('.edit_education').removeClass('education_details_timeline_block');
                    self.$el.find('.education_div_row .education_timeline_div').find('.delete_employee_education_detail').remove();
                    self.$el.find('.addEducationDetails').remove();
                }
			}
			$('[data-bs-toggle="tooltip"]').each(function() {
                var options = {'html': true, 'title': $(this).attr('title')};
                $(this).tooltip(options);
            });
		},

        render_email_audit_details: function(event){
            var self = this;
            rpc.query({
                model: 'candidate.profile',
                method: 'get_candidate_email_audit_details',
                args: [{'candidate_id': parseInt(self.CandidateProfileId)}],
            }).then(function(result) {
                $.each(result,function(index){
                    if(result[index]['mail_cc'] != ''){
                        result[index]['mail_cc'] = result[index]['mail_cc'].replace(/[^A-Za-z0-9,.@_]/g, "");
                        result[index]['mail_cc'] = result[index]['mail_cc'].split(',');
                    }
                    if(result[index]['mail_to'] != ''){
                        result[index]['mail_to'] = result[index]['mail_to'].split(',');
                    }
                });

                self.$el.find('.employee_email_audit_trail_content').empty().append(QWeb.render('candidate_profile_email_audit_table_template', {
                    'result': result, session: session
                }));
                self.$el.find('#employee_profile_email_audit_table').dataTable({
                    "bInfo": false,
                    "bPaginate": true,
                    "bLengthChange": false,
                    "bFilter": false,
                    "fnDrawCallback": function(oSettings) {
                        if (result.length <= 10) {
                            $('#employee_profile_email_audit_table_wrapper .dataTables_paginate').hide();
                        }
                    },
                    "order": [
                        [0, 'desc']
                    ],
                    "columnDefs": [{
                            'orderData': [6],
                            'targets': [0]
                        }, {
                            'targets': [6],
                            'visible': false,
                            'orderable': false,
                            'searchable': false
                        },
                    ]
                });
                if(self.data['status'] == 'Completed' || self.data['status'] == 'Assigned'){
                    self.$el.find(".emailAuditShowinReport").prop('disabled', 'true');
                }
            });
        },

		click_candidate_audit_trail_tab_content: function(event){
            var self = this;
            self.render_candidate_audit_details();
        },

        render_candidate_audit_details: function(event){
            var self = this;
            rpc.query({
                model: 'candidate.profile',
                method: 'get_candidate_audit_details',
                args: [{'candidate_id': parseInt(self.CandidateProfileId)}],
            }).then(function(result) {
				self.$el.find('.candidate_audit_trail_content').empty().append(QWeb.render('candidate_profile_audit_table_template', {
                    'result': result,
                }));
                self.$el.find('#candidate_profile_audit_table').dataTable({
                    "bInfo": false,
                    "bPaginate": true,
                    "bLengthChange": false,
                    "bFilter": false,
                    "order": [
                        [0, 'desc']
                    ],
                    "fnDrawCallback": function(oSettings) {
                        if (result.length <= 10) {
                            $('#candidate_profile_audit_table_wrapper .dataTables_paginate').hide();
                        }
                    },
                    "columnDefs": [{
                            'orderData': [3],
                            'targets': [0]
                        }, {
                            'targets': [3],
                            'visible': false,
                            'searchable': false
                        }
                    ]
                });
            });
        },

		click_view_candidate_file : function(event) {
			var self = this;
			var currentEle = $(event.currentTarget);
			var modelName = '';
			var fileNameAttr = '';
			var args = {};
			if(currentEle.attr('model') == 'candidate.supporting.documents'){
				modelName = 'candidate.supporting.documents',
				args = {'doc_id': parseInt(currentEle.attr('data_id')),'doc_name':'document_file'};
			} else if(currentEle.hasClass('view_employee_education_file')){
				modelName = 'candidate.education.details';
				if(currentEle.hasClass('certificate_doc')){var doc_name = 'education_certificate_file'}
				else{var doc_name = 'education_document_file'}
				args = {'doc_id': currentEle.attr('education_id'),'doc_name':doc_name};
			} else if(currentEle.attr('model') == 'candidate.offer.letter'){
				modelName = 'candidate.offer.letter',
				args = {'doc_id': parseInt(currentEle.attr('data_id')),'doc_name':'offer_letter_file'};
			} else if(currentEle.attr('model') == 'candidate.appointment.letter'){
				modelName = 'candidate.appointment.letter',
				args = {'doc_id': parseInt(currentEle.attr('data_id')),'doc_name':'appointment_letter_file'};
			} else {
				modelName = 'candidate.profile';
				args = {'doc_id': parseInt(currentEle.attr('data_id')),'doc_name':'signed_offer_letter'};
			}
			fileNameAttr = currentEle.hasClass('view_separateViewDocs') ? 'file_name' : 'data_file_name';
			if ($(event.currentTarget).attr('data') == undefined || $(event.currentTarget).attr('data') == 'false') {
				rpc.query({
					model: modelName,
					method: 'get_document_file_data',
					args: [args],
				}).then(function(result) {
					currentEle.attr('data', result['attachment_data']);
					if (currentEle.attr(fileNameAttr).trim().split('.').at(-1) == 'pdf') {
						var data_file = currentEle.attr('data');
						self.$el.find('#modalViewDoc').modal('show');
						self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
						self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
						self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
					} else {
						var data_file = currentEle.attr('data');
						self.$el.find('#modalViewDoc').modal('show');
						self.$el.find('#modalViewDoc .embed_data_exp_doc').hide();
						self.$el.find('#modalViewDoc .embed_data_exp_img').show();
						self.$el.find('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
					}
				});
			} else {
				if ($(event.currentTarget).attr(fileNameAttr).trim().split('.').at(-1) == 'pdf') {
					var data_file = $(event.currentTarget).attr('data');
					self.$el.find('#modalViewDoc').modal('show');
					self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
					self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
					self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
				} else {
					var data_file = $(event.currentTarget).attr('data');
					self.$el.find('#modalViewDoc').modal('show');
					self.$el.find('#modalViewDoc .embed_data_exp_doc').hide();
					self.$el.find('#modalViewDoc .embed_data_exp_img').show();
					self.$el.find('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
				}
			}
		},

		dpd_load: function(data) {
            var self = this;
            var dpds = self.dpds;
            $.each(dpds, function(index) {
                var dpd = dpds[index];
                if ($(dpd.elementId).closest('.modal-content').length != 0)
                    var dropdownParent = $(dpd.elementId).closest('.modal-content');
                else
                    var dropdownParent = $(document.body)
                self.$(dpd.elementId).select9({
                    // tags: true ? dpd.model == 'office.location' : false,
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
                                sorting_field: dpd.sorting_field,
                                current_field_id : dpd.elementId
                            }
                            if (dpd.elementId == '#candidate_profile_state_id') {
                                query['current_field_id'] = dpd.elementId;
                                query['dependent_value'] = self.$('#candidate_profile_country_id').val();
                            }
                            return query;
                        },
                        processResults: function(data, params) {
                            var results = [];
                            //var index = 0
                            var total_count = 0;
                            var page = params.page || 1;
                            var ip_data = jQuery.parseJSON(data);
                            total_count = ip_data.total_count
                            return {
                                results: ip_data.results,
                                pagination: {
                                    more: (page * 10) < total_count
                                }
                            };
                        }
                    },
                    dropdownParent: dropdownParent
                }).on('select9:opening', function(e) {
                    $(this).data('select9').$dropdown.find(':input.select9-search__field').attr('placeholder', 'Search...');
                }).on('select9:select', function(e) {
                    var data = e.params.data;
                    if(data['id'] == data['text']){
                        rpc.query({
                            model: dpd.model,
                            method: 'create_dpd_data',
                            args: [data],
                        }).then(function(result) {
                            $(e.currentTarget).empty().append(`<option value="`+result['id']+`">`+result['text']+`</option>`).val(result['id']).trigger('change');
                        });
                    }
                });
            });
         },

        destroy: function() {
            $('.headerKeyAttributes').empty();
            if (sessionStorage.getItem('candidate_profile_id') === null) {} else {
                sessionStorage.removeItem('candidate_profile_id');
            }
            this._super.apply(this, arguments);
        },

	});

	var send_offer_email_to_candidate = AbstractAction.extend({
		events:{
			// 'change .email_template_category' : 'load_templates',
			//'change .email_template' : 'load_template_data',
			'click .preview_email_attach' : 'download_email_attachment',
			//'change .file_input': 'file_upload_change',
			'click .delete_row':'click_delete_row',
			'click .cancel_email' : 'close_email',
			'click .send_email' : 'send_mail_candidate',
			'change .employeeEmailAttachmentsClass': 'changeEmployeeEmailAttachments',
			'dragenter #EmployeeEmailAttachmentsLabel': 'dragPreventDefault',
            'dragover #EmployeeEmailAttachmentsLabel': 'dragPreventDefault',
            'drop #EmployeeEmailAttachmentsLabel': 'dragPreventDefault',
            'click .delete_employee_email_attachments':'click_delete_invite_file',
		},
		init:function(parent,options){
			this._super(parent, options);
			this.CandidateProfileId =options.CandidateProfileId;
			/*this.experienceId = options.experienceId || false;
			this.educationId = options.educationId || false;*/
			this.record_id = options.record_id || false;
			this.type = options.ttype || 'offer';
			this.recordType = options.recordType;
			this.email_to = options.email_to;
			this.emailCCTags = '';
			this.email_attachments_count_limit = 2;
			this.employeeName = options.employeeName || false;
		},

		start:function(){
			var self=this;
			rpc.query({
		        model: 'candidate.mail.correspondence',
		        method: 'get_offer_letter_mail_template_details',
		        args: [self.CandidateProfileId],
				}).then(function(result){
					self.$el.empty();
					var pager = $(QWeb.render('send_candidate_offer_letter_email',{'result':result,'record_type':self.recordType,'session':session}))
					 self.$el.append(pager)
					 self.$el.find('#email_to').val(self.email_to);
					 self.$el.find('#email_cc').val(result['email_cc']);
					 self.emailCCTags = result['email_cc'];
//					 result['email_cc'].split(',').forEach((element) => {
//					    self.emailCCTags.push(element);
//					 });
					 self.$el.find('#email_to').attr("disabled", "true");
					 self.$el.find('#email_subject').val(result['email_data']['offer_letter_email_subject']);
					 self.$el.find('.email_template_category,.email_template').select2({dropdownParent: self.$el.find('.email_template_category,.email_template').closest('.modal-content')});
					 self.$el.find('#email_body').ckeditor({removePlugins: 'sourcearea',
						height: '315px',
						width:'100%',
						resize_enabled : false,
						removePlugins: 'pastefromword',
						forcePasteAsPlainText : false,
						basicEntities : true,
						entities : true,
						entities_latin : false,
						entities_greek : false,
						entities_processNumerical : false,
						fillEmptyBlocks : function (element) {return true;},
					});
					CKEDITOR.instances['email_body'].setData(result['email_data']['offer_letter_email_body']);
					self.$el.find("#email_body").val(result['email_data']['offer_letter_email_body']);
					self.email_attachments_count_limit = result['email_attachment_file_count_limit'];

					var email_cc_regEx = new RegExp("^[a-zA-Z ][a-zA-Z0-9-.@ ]*$")
					self.$el.find('#email_cc').bind('keyup blur', function(event) {
						var this_val = $(this).val().replace(/,\s*$/, "");
						if (event.keyCode==13 || event.type=='blur') {
							var email_cc = '';
		                    if(email_cc_regEx.test(this_val)){
								email_cc = [this_val];
							} else {
								email_cc = this_val.split(',');
							}
							self.emailCCTags = '';
							var email_validated = false;
							email_cc.forEach((element) => {
                                if(element != ''){
                                    if(ValidateEmail(element)){
                                        $(this).attr('style','color:black !important;');
//                                        self.emailCCTags.push(element);
                                        email_validated = true;
                                    } else {
                                        $(this).attr('style','color:red !important;');
                                        email_validated = false;
                                    }
                                } else {
                                    email_validated = false;
                                }
							});
							if(email_validated){
							    self.emailCCTags = self.$el.find('#email_cc').val();
							} else {
							    self.emailCCTags = '';
							}
		                }
		            });
					setTimeout(function(){
	            		self.get_offer_letter_file(event,self.record_id);
					}, 500);
				});
		},

	    click_delete_row : function(e){
	    	$(e.currentTarget).parent().parent().remove();
	    },

	    close_email : function(e){
	    	var self = this;
	    	self.do_action({
	  		  type: 'ir.actions.act_window_close',
			})
	    },

	    trigger_enter: function(element){
		     var e = $.Event("keyup");
		     if($('#email_cc').val().charAt($('#email_cc').val().length-1) != '>' || $('#email_cc').val().charAt($('#email_cc').val().length-1) != ',' ){
				e.which = 13;
			    e.keyCode = 13;
			    $(element).trigger(e);
			}
			else{
				e.which = 8;
			    e.keyCode = 8;
			    $(element).trigger(e);
			}
		},

		click_delete_invite_file: function(event){
			$(event.currentTarget).parents('.emailAttachmentsContent').remove();
			$('.employee_email_attachment_warning').removeClass("text-danger");
        },

		dragPreventDefault: function(event){
            var self = this;
            event.preventDefault();
            event.stopPropagation();
            if(event.type == 'drop'){
				self.changeEmployeeEmailAttachments(event, event.originalEvent.dataTransfer.files);
            }
        },

        get_offer_letter_file: function(event,record_id){
			var self = this;
			rpc.query({
		        model: 'candidate.offer.letter',
		        method: 'load_candidate_offer_letter_file_email',
		        args: [parseInt(record_id)],
				}).then(function(offer_letter_file){
					var data = {};
					if(offer_letter_file['filecontent'] && offer_letter_file['fileDetails']){
						var files = offer_letter_file['fileDetails'];
						var filecontent = offer_letter_file['filecontent'];
						$('.emailOfferLetterAttachmentsDiv').find('.emailAttachmentsDocRows').show();
    					data['file_name'] = files['offer_letter_file_name'];
                        data['file_type'] = files['offer_letter_file_name'].trim().split('.').at(-1).trim();
                        data['file_size'] = ((files['offer_letter_file_size']/1000)/1000).toFixed(2);
                        data['file'] =  filecontent;
                        data['model'] = 'candidate.offer.letter';
                        $('.emailOfferLetterAttachmentsDiv').find('.emailAttachmentsDocRowsUL').append(QWeb.render('separateCandidateViewDocs', {'res':data,'isDelVis':true}))
					}
				});
		},

		changeEmployeeEmailAttachments: function(event,ipfiles=[]) {
			var self = this;
			var currentEle = $(event.currentTarget).parents('.email_template_div');
			currentEle.find('.employee_email_attachment_warning').show();
            currentEle.find(".employee_email_attachment_warning").removeClass("text-danger");

            if(ipfiles && ipfiles.length){
                var files = ipfiles;
            } else {
                var files = currentEle.find('.employeeEmailAttachmentsClass').prop('files');
            }
            var total_length = currentEle.find('.emailAttachmentsContent').length + files.length;
            if(files.length != 0  && files.length <= parseInt(self.email_attachments_count_limit) && total_length <= parseInt(self.email_attachments_count_limit)){
				$.each(files, function (i) {
					var data = {};
            		var reg = /(.*?)\.(pdf|jpg|jpeg|png)$/i;
                    if(files[i].name.match(reg)){
						currentEle.find('.employee_email_attachment_warning').removeClass("text-danger");
						var reader = new FileReader();
                        reader.readAsDataURL(files[i]);
                        reader.onload = function(upload) {
                            if (upload.total <= session.max_file_upload_size) {
								currentEle.find('.emailAttachmentsDocRows').show();
								currentEle.find('.employee_email_attachment_warning').removeClass("text-danger");
                                data['file_name'] = files[i].name;
			                    data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
			                    data['file_size'] = files[i].size/1000;
			                    data['file'] =  upload.target.result.split(',')[1];
                                currentEle.find('.emailAttachmentsDocRowsUL').append(QWeb.render('emailAttachmentsDocs', {'res':data,'isDelVis':true}))
                            } else {
								currentEle.find('.employee_email_attachment_warning').addClass("text-danger");
                            }
                       }
                   } else {
						currentEle.find('.employee_email_attachment_warning').addClass("text-danger");
					}
				});
			} else {
				currentEle.find('.employee_email_attachment_warning').addClass("text-danger");
            }
		},

	    send_mail_candidate: function(e){
	    	var self = this;
	    	// self.trigger_enter('#email_cc');
	    	var data = self.get_data();
	    	var attachment_list =[];
	    	data['attachment']=[];
	    	var msg = self.validate_data();
	    	if(!msg){
	    		var attachments = self.$el.find('ul.emailAttachmentsDocRowsUL li.separateDocContent div.DocContent_doc')
	        	_.each(attachments,function(attachment){
					if($(attachment).attr('file_name')){
	        			var file_dict ={}
	        			file_dict['file_content'] = $(attachment).attr('data');
	                	file_dict['file_name'] = $(attachment).attr('file_name');
	                	attachment_list.push(file_dict)
	        		}
	          	}).promise().done(function(){
	          	data['attachment']=attachment_list;
	          	rpc.query({
			        model: 'candidate.mail.correspondence',
			        method: 'send_mail_candidate',
			        args: [data],
				}).then(function(result){
					self.close_email();
					if(result){
                        $.toast({
                            heading: 'Success',
                            text: 'Email sent successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right',
                            loader: true,
                            stack : 1,
                            hideAfter : 5000,
                            loaderBg: '#FFB91D'
                        });
					} else {
                        $.toast({
                            heading: 'Error',
                            text: 'Unable to send the email',
                            showHideTransition: 'slide',
                            icon: 'error',
                            position: 'top-right',
                            loader: true,
                            stack : 1,
                            hideAfter : 5000,
                            loaderBg: '#FFB91D'
                        });
					}
				});
	          });
	    	} else {
                $.toast({
                        heading: 'Validation Error(s)',
                        text: '<div style="text-align:left; text-justify: inter-word;"><ul>'+msg+'</ul></div>',
                        showHideTransition: 'slide',
                        icon: 'error',
                        position: 'top-right',
                        loader: true,
                        stack : 1,
                        hideAfter : 5000,
                        loaderBg: '#FFB91D'
                    });
	    	}
	    },

	    get_data: function(){
	    	var self = this;
	    	var data ={}
	    	data['email_to'] = self.$el.find('#email_to').val();
	    	data['email_cc'] = self.emailCCTags;
	    	data['email_subject'] = self.$el.find("#email_subject").val();
	    	data['template'] = self.$el.find('select.email_template').val();
	    	data['email_body'] = self.$el.find('#email_body').val();
	    	data['candidate_id'] = self.CandidateProfileId;
	    	data['recordType'] = self.recordType;
	    	data['type'] = self.type;
	    	return data;
	    },

	    validate_data: function(){
	    	var self = this;
	    	var msg =""
	    	if(self.$el.find('#email_to').val().length == 0){
	    		msg += "<li>Please provide a To email address.</li>"
	    		self.$el.find('#email_to').addClass('border-danger');
	    	} else {
				self.$el.find('#email_to').removeClass('border-danger');
			}
	    	if(!self.$el.find('#email_subject').val().trim()){
	    		msg += "<li>Please provide a email subject.</li>"
	    		self.$el.find('#email_subject').addClass('border-danger');
	    	} else {
				self.$el.find('#email_subject').removeClass('border-danger');
			}
	    	if(!self.$el.find('#email_body').val().trim()){
	    		msg += "<li>Please provide a email body.</li>"
	    	}
	    	var body_html=self.$el.find('#email_body').val();
	    	var patt = /\{\{([^}]*)\}\}/gm;
			var patt_result = body_html.match(patt);
			if(patt_result){
				msg += "<li>Please fill "+patt_result+"</li>";
			}
	    	return msg;
	    },
	});

	//Candidate Education Details
      var temporary_candidate_education_details = AbstractAction.extend({

			init:function(parent,options){
				this._super(parent, options);
				this.employeeId =options.employeeId;
				this.data =options.data;
				this.education_type = options.education_type || '';
				//this.hscEndMonth = options.hsc_end_month;
				/*if(this.hscEndMonth == ''){
					this.hscEndMonth = options.sslc_end_month;
				}*/
				this.yop_format = 'YYYY';
				this.start_date = $("#employee_date_of_birth").val() || '';
				//this.degree_start_month = (this.hscEndMonth != '') ? new Date(moment(this.hscEndMonth, this.month_format, true).format('DD/MM/YYYY')) : '';
			},

			events : {
				'change #employeeEducationType':'change_employee_education_type',
				'click .evi-calender-alt-2': 'click_init_calendar_icon',
				'change .employeeEducationDocfile':'change_employeeEducationDocumentfile',
				'change .employeeEducationCertfile':'change_employeeEducationCertificatefile',
				'click .save_employee_education_data':'save_employee_education_data',
			},

			start : function(){
				var self=this;
				self.$el.empty();
				self.dpds = [
					{
	                    'model': 'res.degree.header',
	                    'fields': ["id", "course_full_name"],
	                    'filter': 'course_full_name',
	                    'operator': 'ilike',
	                    'elementId': '#employeeEducationDegree',
	                    'event': ['keyup'],
	                    'sorting_field': ["id"],
	                }, {
	                    'model': 'res.specialization.details',
	                    'fields': ["id", "name"],
	                    'filter': 'name',
	                    'operator': 'ilike',
	                    'elementId': '#employeeEducationSpecialization',
	                    'event': ['keyup'],
	                    'sorting_field': ["id"],
	                },
				];
				self.$el.append(QWeb.render('employee_education_form_template', {'data': self.data, session: session}));
				setTimeout(function(){
			   		self.dpd_load(self.data);
				}, 500);
				if(self.data){
					if (self.data['education_type']) {
						self.$el.find('#employeeEducationType').val(self.data['education_type']);
						if (self.data['education_type'] == 'Higher' || self.data['education_type'] == 'Secondary'){
							self.$el.find('#employee_education_div_specialization').attr('style', 'display:none !important;');
							self.$el.find('#employee_education_div_university_name').attr('style', 'display:none !important;');
							self.$el.find("#employee_education_div_marksheet_certificate_file").attr('style', 'display:none !important;');
						} else {
							self.$el.find('#employee_education_div_specialization').removeAttr('style');
							self.$el.find('#employee_education_div_university_name').removeAttr('style');
							self.$el.find("#employee_education_div_marksheet_certificate_file").removeAttr('style');
						}
		            }
		            if (self.data['education_document_file_name']) {
		                self.$el.find('#nonemptyEducationLabel').text(self.data['education_document_file_name']);
		            } else {
						self.$el.find('#nonemptyEducationLabel').text('No file chosen');
					}
					if (self.data['education_certificate_file_name']) {
		                self.$el.find('#nonemptyEducationCertLabel').text(self.data['education_certificate_file_name']);
		            } else {
						self.$el.find('#nonemptyEducationCertLabel').text('No file chosen');
					}
				}

				self.$el.find('.date-picker').datepicker({
	                format: 'dd/mm/yyyy',//session.date_format,
	                autoclose: true,
	                maxViewMode: 'years',
	                todayBtn: "linked",
	                startDate: null,
	                endDate : new Date(),
	             });

                self.$el.find('.year_picker').datepicker({
                    format: 'yyyy',
                    startView: "years",
                    minViewMode: "years",
                    maxViewMode: 'years',
                    autoclose: true,
                    startDate: $(event.currentTarget).val() ? new Date('01/01/'+(new Date(moment($(event.currentTarget).val(), 'MMMM YYYY', true).format('DD/MM/YYYY')).getFullYear())) : null,
                    endDate: new Date(),
                });
			},

			save_employee_education_data : function(event){
				var self = this;
				var employee_education_data = {};
				var validate_employee_education_data = true;
				var error_message = '';
				var is_school_level = false;
				self.$el.find('.save_employee_education_data').prop('disabled', 'true');
				employee_education_data['candidate_id'] = parseInt(self.employeeId);
				employee_education_data['id'] = self.$el.find('.employeeEducationId').val();
				if(self.$el.find('#employeeEducationDegree').val()){
	            	employee_education_data['degree'] = self.$el.find('#employeeEducationDegree').val();
	            }
	            if(self.$el.find('#employeeEducationSpecialization').val()){
	            	employee_education_data['specialization'] = self.$el.find('#employeeEducationSpecialization').val();
	            }
	            employee_education_data['marks_obtained'] = self.$el.find('#employeeEducationMarksObtained').val();
            	employee_education_data['institute_name'] = self.$el.find('#employeeEducationInstituteName').val().trim();
            	employee_education_data['university_name'] = self.$el.find('#employeeEducationUniversityName').val().trim();
            	employee_education_data['from_date'] = self.$el.find('#employeeEducationFromDate').val();
            	employee_education_data['to_date'] = self.$el.find('#employeeEducationToDate').val();
            	employee_education_data['year_of_passing'] = self.$el.find('#employeeEducationYearOfPassing').val();
            	employee_education_data['education_document_file_name'] = self.$el.find('.employeeEducationDocumentData').attr('data_file_name');
            	employee_education_data['education_certificate_file_name'] = self.$el.find('.employeeEducationCertificateData').attr('data_file_name');

            	if (self.$el.find('.employeeEducationCertificateData').attr('data_file')){
		            employee_education_data['education_certificate_file'] = self.$el.find('.employeeEducationCertificateData').attr('data_file');
		            employee_education_data['education_certificate_file_size'] = self.$el.find('.employeeEducationCertificateData').attr('data_file_size');
	            }
            	if (self.$el.find('.employeeEducationDocumentData').attr('data_file')){
		            employee_education_data['education_document_file'] = self.$el.find('.employeeEducationDocumentData').attr('data_file');
		            employee_education_data['education_document_file_size'] = self.$el.find('.employeeEducationDocumentData').attr('data_file_size');
	            }
	            employee_education_data['education_type'] = self.$el.find('#employeeEducationType').val();

	            if(self.$el.find('#employeeEducationType').val() == null || self.$el.find('#employeeEducationType').val() ==''){
					validate_employee_education_data = false;
					error_message += '<li>Please Select Education Type </li>';
					self.$el.find('#employeeEducationType').attr('style','border-color:red !important;width:100%;');
				} else {
					is_school_level = self.$el.find('#employeeEducationType').val() == 'Higher' || self.$el.find('#employeeEducationType').val() == 'Secondary' ? true : false;
					self.$el.find('#employeeEducationType').attr('style','width:100%;');
				}
				if(self.$el.find('#employeeEducationDegree').val() == '' || self.$el.find('#employeeEducationDegree').val() === null){
					validate_employee_education_data = false;
					error_message += '<li>Please Select Degree </li>';
					self.$el.find('#employee_education_div_degree  > div > span > span.selection > span').attr('style','border-color:red !important;width:100%;');
				} else {
					self.$el.find('#employee_education_div_degree  > div > span > span.selection > span').attr('style','width:100%;');
				}
				if(!(is_school_level)){
					if(self.$el.find('#employeeEducationSpecialization').val() == '' || self.$el.find('#employeeEducationSpecialization').val() === null){
						validate_employee_education_data = false;
						error_message += '<li>Please Select Specialization</li>';
						self.$el.find('#employee_education_div_specialization > div > span > span.selection > span').attr('style','border-color:red !important;width:100%;');
					} else {
						self.$el.find('#employee_education_div_specialization > div > span > span.selection > span').attr('style','width:100%;');
					}
					if(employee_education_data['university_name'].length == 0 && employee_education_data['university_name'].length < 3){
						validate_employee_education_data = false;
						error_message += '<li>Please Enter Valid University Name </li>';
						self.$el.find('#employeeEducationUniversityName').attr('style','border-color:red !important;width:100%;');
					} else {
						self.$el.find('#employeeEducationUniversityName').attr('style','width:100%;');
					}
					//Education Certificate
					if(typeof(employee_education_data['education_certificate_file_name']) != 'undefined' && employee_education_data['education_certificate_file_name'] != ''){
						if (!(validate_fileupload(employee_education_data['education_certificate_file_name']))){
							validate_employee_education_data = false;
							error_message += '<li>Please Upload Valid Degree / Course Completion Certificate</li>';
							self.$el.find('.collegeEducationCertificateFormatSizeWarning').addClass("text-danger");
						} else {
							self.$el.find('.collegeEducationCertificateFormatSizeWarning').removeClass("text-danger");
						}
					} else {
						validate_employee_education_data = false;
						error_message += '<li>Please Upload Valid Degree / Course Completion Certificate</li>';
						self.$el.find('.collegeEducationCertificateFormatSizeWarning').addClass("text-danger");
					}
				}
				if(employee_education_data['marks_obtained'].length == 0){
					validate_employee_education_data = false;
					error_message += '<li>Please Enter Percentage / CGPA </li>';
					self.$el.find('#employeeEducationMarksObtained').attr('style','border-color:red !important;width:100%;');
				} else {
					self.$el.find('#employeeEducationMarksObtained').attr('style','width:100%;');
				}
				if(employee_education_data['institute_name'].length == 0 && employee_education_data['institute_name'].length < 3){
					validate_employee_education_data = false;
					error_message += '<li>Please Enter Valid Institute Name </li>';
					self.$el.find('#employeeEducationInstituteName').attr('style','border-color:red !important;width:100%;');
				} else {
					self.$el.find('#employeeEducationInstituteName').attr('style','width:100%;');
				}
				if(employee_education_data['from_date'].length == 0 || employee_education_data['to_date'].length == 0){
					validate_employee_education_data = false;
					error_message += '<li>Please Enter From / To Date</li>';
					self.$el.find('#employeeEducationFromDate').attr('style','border-color:red !important;width:100%;');
					self.$el.find('#employeeEducationToDate').attr('style','border-color:red !important;width:100%;');
				} else {
					self.$el.find('#employeeEducationFromDate').attr('style','width:100%;');
					self.$el.find('#employeeEducationToDate').attr('style','width:100%;');
				}
				if(employee_education_data['year_of_passing'].length == 0){
					validate_employee_education_data = false;
					error_message += '<li>Please Enter Year Of Passing </li>';
					self.$el.find('#employeeEducationYearOfPassing').attr('style','border-color:red !important;width:100%;');
				} else {
					self.$el.find('#employeeEducationYearOfPassing').attr('style','width:100%;');
				}
				//Consolidated Marksheet
				if(typeof(employee_education_data['education_document_file_name']) != 'undefined' && employee_education_data['education_document_file_name'] != ''){
					if (!(validate_fileupload(employee_education_data['education_document_file_name']))){
						validate_employee_education_data = false;
						error_message += '<li>Please Upload Valid Consolidated Marksheet</li>';
						self.$el.find('.collegeEducationDocumentFormatSizeWarning').addClass("text-danger");
					} else {
						self.$el.find('.collegeEducationDocumentFormatSizeWarning').removeClass("text-danger");
					}
				} else {
					validate_employee_education_data = false;
					error_message += '<li>Please Upload Valid Consolidated Marksheet</li>';
					self.$el.find('.collegeEducationDocumentFormatSizeWarning').addClass("text-danger");
				}

				if(validate_employee_education_data){
					rpc.query({
		                model: 'candidate.education.details',
		                method: 'save_employee_education_details',
		                args: [employee_education_data],
		            }).then(function(result) {
						self.$el.find('.save_employee_education_data').removeAttr('disabled');
						if(result['status'] != false){
							$('.modal-header .close').click();
					   	} else {
							$.toast({
			                    text: '<div style="text-align:left; text-justify: inter-word;"><ul>'+result['error_message']+'</ul></div>',
			                    heading: "Validation Error(s)",
			                    showHideTransition: 'slide',
			                    icon: 'error',
			                    position: 'top-right',
			                    loader: true,
			                    stack : 1,
			                    hideAfter : 5000,
			                    loaderBg: '#FFB91D'
			                });
						}
		            });
				} else {
					$.toast({
	                    text: '<div style="text-align:left; text-justify: inter-word;"><ul>'+error_message+'</ul></div>',
	                    heading: "Validation Error(s)",
	                    showHideTransition: 'slide',
	                    icon: 'error',
	                    position: 'top-right',
	                    loader: true,
	                    stack : 1,
	                    hideAfter : 5000,
	                    loaderBg: '#FFB91D'
	                });
	                self.$el.find('.save_employee_education_data').removeAttr('disabled');
					return false;
				}
			},

			change_employeeEducationCertificatefile: function(event){
				var self = this;
				var fileName = self.$(event.currentTarget).val().split("\\").pop();
	            var file = self.$(event.currentTarget).prop('files')[0];
	            self.$el.find('.collegeEducationCertificateFormatSizeWarning').removeClass("text-danger");
	            if (fileName && validate_fileupload(self.$(event.currentTarget).val())) {
					var reader = new FileReader();
		            reader.readAsDataURL(file);
		            reader.onload = function(upload) {
		                if (upload.total <= session.max_file_upload_size) {
							self.$el.find('.collegeEducationCertificateFormatSizeWarning').removeClass("text-danger");
		                    self.$el.find('.employeeEducationCertificateData').attr('data_file', upload.target.result.split(',')[1]);
		                    self.$el.find('.employeeEducationCertificateData').attr('data_file_name', fileName);
		                    self.$el.find('#nonemptyEducationCertLabel').text(fileName);
		                    self.$el.find('.employeeEducationCertificateData').attr('data_file_size', Math.round((4 * Math.ceil((upload.target.result.split(',')[1].length / 3)) * 0.5624896334383812) / 1000, 2));
		                } else {
							self.$el.find('.collegeEducationCertificateFormatSizeWarning').addClass("text-danger");
		                }
		            };
	            } else {
					self.$el.find('.collegeEducationCertificateFormatSizeWarning').addClass("text-danger");
				}
			},

			change_employeeEducationDocumentfile: function(event){
				var self = this;
				var fileName = self.$(event.currentTarget).val().split("\\").pop();
	            var file = self.$(event.currentTarget).prop('files')[0];
	            self.$el.find('.collegeEducationDocumentFormatSizeWarning').removeClass("text-danger");
	            if (fileName && validate_fileupload(self.$(event.currentTarget).val())) {
					var reader = new FileReader();
		            reader.readAsDataURL(file);
		            reader.onload = function(upload) {
		                if (upload.total <= session.max_file_upload_size) {
							self.$el.find('.collegeEducationDocumentFormatSizeWarning').removeClass("text-danger");
		                    self.$el.find('.employeeEducationDocumentData').attr('data_file', upload.target.result.split(',')[1]);
		                    self.$el.find('.employeeEducationDocumentData').attr('data_file_name', fileName);
		                    self.$el.find('#nonemptyEducationLabel').text(fileName);
		                    self.$el.find('.employeeEducationDocumentData').attr('data_file_size', Math.round((4 * Math.ceil((upload.target.result.split(',')[1].length / 3)) * 0.5624896334383812) / 1000, 2));
		                } else {
							self.$el.find('.collegeEducationDocumentFormatSizeWarning').addClass("text-danger");
		                }
		            };
	            } else {
					self.$el.find('.collegeEducationDocumentFormatSizeWarning').addClass("text-danger");
				}
			},

			change_employee_education_type : function(event){
				var self = this;
				self.education_type = self.$el.find('#employeeEducationType').val()
				self.$el.find('#employeeEducationDegree').val('').trigger('change');
				self.$el.find('#employeeEducationSpecialization').val('').trigger('change');
				if (self.$el.find('#employeeEducationType').val() == 'Higher' || self.$el.find('#employeeEducationType').val() == 'Secondary'){
					self.$el.find('#employee_education_div_specialization').attr('style', 'display:none !important;');
					self.$el.find('#employee_education_div_university_name').attr('style', 'display:none !important;');
					self.$el.find("#employee_education_div_marksheet_certificate_file").attr('style', 'display:none !important;');
				} else {
					self.$el.find('#employee_education_div_specialization').removeAttr('style');
					self.$el.find('#employee_education_div_university_name').removeAttr('style');
					self.$el.find("#employee_education_div_marksheet_certificate_file").removeAttr('style');
				}
			},

			click_init_calendar_icon : function(event){
	            $(event.currentTarget).parent('a').siblings('input').focus();
	            $(event.currentTarget).parent('a').siblings('input').datepicker('show');
	        },

			dpd_load: function(data) {
	            var self = this;
	            var dpds = self.dpds;
	            $.each(dpds, function(index) {
	                var dpd = dpds[index];
	            	if ($(dpd.elementId).closest('.modal-content').length != 0)
	                	var dropdownParent = $(dpd.elementId).closest('.modal-content');
	                else
	                	var dropdownParent = $(document.body)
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
								if (dpd.elementId == '#employeeEducationSpecialization') {
									query['current_field_id'] = dpd.elementId;
	                                query['dependent_value'] = self.$('#employeeEducationDegree').val();
	                            }
	                            if(dpd.elementId == '#employeeEducationDegree'){
									query['dependent_value'] = self.education_type;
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
	                    dropdownParent: dropdownParent
	                }).on('select9:opening', function(e) {
		                $(this).data('select9').$dropdown.find(':input.select9-search__field').attr('placeholder', 'Search...');
		            });
	            });
        	},
	  });

	  var send_appointment_email_to_candidate = AbstractAction.extend({
		events:{
			// 'change .email_template_category' : 'load_templates',
			//'change .email_template' : 'load_template_data',
			'click .preview_email_attach' : 'download_email_attachment',
			//'change .file_input': 'file_upload_change',
			'click .delete_row':'click_delete_row',
			'click .cancel_email' : 'close_email',
			'click .send_email' : 'send_mail_candidate',
			'change .employeeEmailAttachmentsClass': 'changeEmployeeEmailAttachments',
			'dragenter #EmployeeEmailAttachmentsLabel': 'dragPreventDefault',
            'dragover #EmployeeEmailAttachmentsLabel': 'dragPreventDefault',
            'drop #EmployeeEmailAttachmentsLabel': 'dragPreventDefault',
            'click .delete_employee_email_attachments':'click_delete_invite_file',
		},
		init:function(parent,options){
			this._super(parent, options);
			this.CandidateProfileId =options.CandidateProfileId;
			/*this.experienceId = options.experienceId || false;
			this.educationId = options.educationId || false;*/
			this.record_id = options.record_id || false;
			this.type = options.ttype || 'appointment';
			this.recordType = options.recordType;
			this.email_to = options.email_to;
			this.emailCCTags = '';
			this.email_attachments_count_limit = 2;
			this.employeeName = options.employeeName || false;
		},

		start:function(){
			var self=this;
			rpc.query({
		        model: 'candidate.mail.correspondence',
		        method: 'get_appointment_letter_mail_template_details',
		        args: [self.CandidateProfileId],
            }).then(function(result){
                self.$el.empty();
                var pager = $(QWeb.render('send_candidate_appointment_letter_email', {'result':result, 'record_type':self.recordType, 'session':session}))
                 self.$el.append(pager)
                 self.$el.find('#email_to').val(self.email_to);
                 self.$el.find('#email_cc').val(result['email_cc']);
                 self.emailCCTags = result['email_cc'];
//					 result['email_cc'].split(',').forEach((element) => {
//					    self.emailCCTags.push(element);
//					 });
                 self.$el.find('#email_to').attr("disabled", "true");
                 self.$el.find('#email_subject').val(result['email_data']['appointment_letter_email_subject']);
                 self.$el.find('.email_template_category,.email_template').select2({dropdownParent: self.$el.find('.email_template_category,.email_template').closest('.modal-content')});
                 self.$el.find('#email_body').ckeditor({removePlugins: 'sourcearea',
                    height: '315px',
                    width:'100%',
                    resize_enabled : false,
                    removePlugins: 'pastefromword',
                    forcePasteAsPlainText : false,
                    basicEntities : true,
                    entities : true,
                    entities_latin : false,
                    entities_greek : false,
                    entities_processNumerical : false,
                    fillEmptyBlocks : function (element) {return true;},
                });
                CKEDITOR.instances['email_body'].setData(result['email_data']['appointment_letter_email_body']);
                self.$el.find("#email_body").val(result['email_data']['appointment_letter_email_body']);
                self.email_attachments_count_limit = result['email_attachment_file_count_limit'];


                var email_cc_regEx = new RegExp("^[a-zA-Z ][a-zA-Z0-9-.@ ]*$")
                self.$el.find('#email_cc').bind('keyup blur', function(event) {
                    var this_val = $(this).val().replace(/,\s*$/, "");
                    if (event.keyCode==13 || event.type=='blur') {
                        var email_cc = '';
                        if(email_cc_regEx.test(this_val)){
                            email_cc = [this_val];
                        } else {
                            email_cc = this_val.split(',');
                        }
                        self.emailCCTags = '';
                        var email_validated = false;
                        email_cc.forEach((element) => {
                            if(element != ''){
                                if(ValidateEmail(element)){
                                    $(this).attr('style','color:black !important;');
                                    email_validated = true;
//                                        self.emailCCTags.push(element);
                                } else {
                                    $(this).attr('style','color:red !important;');
                                    email_validated = false;
                                }
                            } else {
                                email_validated = false;
                            }
                            if(email_validated){
                                self.emailCCTags = self.$el.find('#email_cc').val();
                            } else {
                                self.emailCCTags = '';
                            }
                        });
                    }
                });
                setTimeout(function(){
                    self.get_appointment_letter_file(event,self.record_id);
                }, 500);
            });
		},

	    click_delete_row: function(e){
	    	$(e.currentTarget).parent().parent().remove();
	    },

	    close_email : function(e){
	    	var self = this;
	    	self.do_action({
                type: 'ir.actions.act_window_close',
			})
	    },

	    trigger_enter: function(element){
		     var e = $.Event("keyup");
		     if($('#email_cc').val().charAt($('#email_cc').val().length-1) != '>' || $('#email_cc').val().charAt($('#email_cc').val().length-1) != ',' ){
				e.which = 13;
			    e.keyCode = 13;
			    $(element).trigger(e);
			} else {
				e.which = 8;
			    e.keyCode = 8;
			    $(element).trigger(e);
			}
		},

		click_delete_invite_file: function(event){
			$(event.currentTarget).parents('.emailAttachmentsContent').remove();
			$('.employee_email_attachment_warning').removeClass("text-danger");
        },

		dragPreventDefault: function(event){
            var self = this;
            event.preventDefault();
            event.stopPropagation();
            if(event.type == 'drop'){
				self.changeEmployeeEmailAttachments(event, event.originalEvent.dataTransfer.files);
            }
        },

        get_appointment_letter_file: function(event,record_id){
			var self = this;
			rpc.query({
		        model: 'candidate.appointment.letter',
		        method: 'load_candidate_appointment_letter_file_email',
		        args: [parseInt(record_id)],
				}).then(function(appointment_letter_file){
					var data = {};
					if(appointment_letter_file['filecontent'] && appointment_letter_file['fileDetails']){
						var files = appointment_letter_file['fileDetails'];
						var filecontent = appointment_letter_file['filecontent'];
						$('.emailappointmentLetterAttachmentsDiv').find('.emailAttachmentsDocRows').show();
    					data['file_name'] = files['appointment_letter_file_name'];
                        data['file_type'] = files['appointment_letter_file_name'].trim().split('.').at(-1).trim();
                        data['file_size'] = ((files['appointment_letter_file_size']/1000)/1000).toFixed(2);
                        data['file'] =  filecontent;
                        data['model'] = 'candidate.appointment.letter';
                        $('.emailappointmentLetterAttachmentsDiv').find('.emailAttachmentsDocRowsUL').append(QWeb.render('separateCandidateViewDocs', {'res':data,'isDelVis':true}))
					}
				});
		},

		changeEmployeeEmailAttachments: function(event,ipfiles=[]) {
			var self = this;
			var currentEle = $(event.currentTarget).parents('.email_template_div');
			currentEle.find('.employee_email_attachment_warning').show();
            currentEle.find(".employee_email_attachment_warning").removeClass("text-danger");

            if(ipfiles && ipfiles.length){
                var files = ipfiles;
            } else {
                var files = currentEle.find('.employeeEmailAttachmentsClass').prop('files');
            }
            var total_length = currentEle.find('.emailAttachmentsContent').length + files.length;
            if(files.length != 0  && files.length <= parseInt(self.email_attachments_count_limit) && total_length <= parseInt(self.email_attachments_count_limit)){
				$.each(files, function (i) {
					var data = {};
            		var reg = /(.*?)\.(pdf|jpg|jpeg|png)$/i;
                    if(files[i].name.match(reg)){
						currentEle.find('.employee_email_attachment_warning').removeClass("text-danger");
						var reader = new FileReader();
                        reader.readAsDataURL(files[i]);
                        reader.onload = function(upload) {
                            if (upload.total <= session.max_file_upload_size) {
								currentEle.find('.emailAttachmentsDocRows').show();
								currentEle.find('.employee_email_attachment_warning').removeClass("text-danger");
                                data['file_name'] = files[i].name;
			                    data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
			                    data['file_size'] = files[i].size/1000;
			                    data['file'] =  upload.target.result.split(',')[1];
                                currentEle.find('.emailAttachmentsDocRowsUL').append(QWeb.render('emailAttachmentsDocs', {'res':data,'isDelVis':true}))
                            } else {
								currentEle.find('.employee_email_attachment_warning').addClass("text-danger");
                            }
                       }
                   } else {
						currentEle.find('.employee_email_attachment_warning').addClass("text-danger");
					}
				});
			} else {
				currentEle.find('.employee_email_attachment_warning').addClass("text-danger");
            }
		},

	    send_mail_candidate: function(e){
	    	var self = this;
	    	// self.trigger_enter('#email_cc');
	    	var data = self.get_data();
	    	var attachment_list =[];
	    	data['attachment']=[];
	    	var msg = self.validate_data();
	    	if(!msg){
	    		var attachments = self.$el.find('ul.emailAttachmentsDocRowsUL li.separateDocContent div.DocContent_doc')
	        	_.each(attachments,function(attachment){
					if($(attachment).attr('file_name')){
	        			var file_dict ={}
	        			file_dict['file_content'] = $(attachment).attr('data');
	                	file_dict['file_name'] = $(attachment).attr('file_name');
	                	attachment_list.push(file_dict)
	        		}
	          	}).promise().done(function(){
	          	data['attachment']=attachment_list;
	          	rpc.query({
			        model: 'candidate.mail.correspondence',
			        method: 'send_mail_candidate',
			        args: [data],
				}).then(function(result){
					self.close_email();
					if(result){
                        $.toast({
                            heading: 'Success',
                            text: 'Email sent successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right',
                            loader: true,
                            stack : 1,
                            hideAfter : 5000,
                            loaderBg: '#FFB91D'
                        });
					} else {
                        $.toast({
                            heading: 'Error',
                            text: 'Unable to send the email',
                            showHideTransition: 'slide',
                            icon: 'error',
                            position: 'top-right',
                            loader: true,
                            stack : 1,
                            hideAfter : 5000,
                            loaderBg: '#FFB91D'
                        });
					}
				});
	          });
	    	} else {
                $.toast({
                        heading: 'Validation Error(s)',
                        text: '<div style="text-align:left; text-justify: inter-word;"><ul>'+msg+'</ul></div>',
                        showHideTransition: 'slide',
                        icon: 'error',
                        position: 'top-right',
                        loader: true,
                        stack : 1,
                        hideAfter : 5000,
                        loaderBg: '#FFB91D'
                    });
	    	}
	    },

	    get_data: function(){
	    	var self = this;
	    	var data ={}
	    	data['email_to'] = self.$el.find('#email_to').val();
	    	data['email_cc'] = self.emailCCTags;
	    	data['email_subject'] = self.$el.find("#email_subject").val();
	    	data['template'] = self.$el.find('select.email_template').val();
	    	data['email_body'] = self.$el.find('#email_body').val();
	    	data['candidate_id'] = self.CandidateProfileId;
	    	data['recordType'] = self.recordType;
	    	data['type'] = self.type;
	    	return data;
	    },

	    validate_data: function(){
	    	var self = this;
	    	var msg =""
	    	if(self.$el.find('#email_to').val().length == 0){
	    		msg += "<li>Please provide a To email address.</li>"
	    		self.$el.find('#email_to').addClass('border-danger');
	    	} else {
				self.$el.find('#email_to').removeClass('border-danger');
			}
	    	if(!self.$el.find('#email_subject').val().trim()){
	    		msg += "<li>Please provide a email subject.</li>"
	    		self.$el.find('#email_subject').addClass('border-danger');
	    	} else {
				self.$el.find('#email_subject').removeClass('border-danger');
			}
	    	if(!self.$el.find('#email_body').val().trim()){
	    		msg += "<li>Please provide a email body.</li>"
	    	}
	    	var body_html=self.$el.find('#email_body').val();
	    	var patt = /\{\{([^}]*)\}\}/gm;
			var patt_result = body_html.match(patt);
			if(patt_result){
				msg += "<li>Please fill "+patt_result+"</li>";
			}
	    	return msg;
	    },
	});

    // Add Exteneded Action to Core Registry
    core.action_registry.add('send.offer.email.candidate.template', send_offer_email_to_candidate);
    core.action_registry.add('send.appointment.email.candidate.template', send_appointment_email_to_candidate);
    core.action_registry.add('hr.xploria.temporary.candidate.profile.tree.view', candidate_profile_tree_view_action);
    core.action_registry.add('hr.xploria.temporary.candidate.profile.form.view', candidate_profile_form_view_action);
    core.action_registry.add('hr.xploria.temporary.candidate.education.details', temporary_candidate_education_details);
});